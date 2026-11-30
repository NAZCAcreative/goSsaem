// Render wardrobe combinations through the same browser compositor used on the map.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const sharp = require('sharp');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const studentDir = path.join(root, 'public/campus/plaza/students');
const moduleCode = ts.transpileModule(fs.readFileSync(path.join(root,'src/components/campus/plaza-costume.ts'),'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function test() {
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    const page = await browser.newPage({viewport:{width:1024,height:900},deviceScaleFactor:1});
    await page.route('http://plaza.test/**', route => {
      const url=new URL(route.request().url());
      if(url.pathname==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#c1d598}main{width:784px;display:grid;grid-template-columns:repeat(7,112px)}canvas{width:112px;height:140px}</style><main></main>'});
      if(url.pathname==='/renderer.js') return route.fulfill({contentType:'text/javascript',body:moduleCode});
      const asset=url.pathname.match(/^\/campus\/plaza\/students\/rig\/((?:hana|ken)(?:-sit)?(?:-materials)?\.(?:webp|json|png))$/);
      return asset ? route.fulfill({path:path.join(studentDir,'rig',asset[1])}) : route.fulfill({status:404,body:''});
    });
    await page.goto('http://plaza.test/');
    const result=await page.evaluate(async () => {
      const {composeStudent}=await import('/renderer.js');
      const poses=['front','back','left','wave','walk-front','walk-back','walk-left'];
      const hana={model:'hana',skin:'peach',hair:'signature',hairColor:'original',top:'spring',bottom:'skirt',shoes:'loafers',accessory:'none'};
      const ken={...hana,model:'ken',bottom:'shorts',shoes:'sneakers'};
      const examples=[
        hana, {...hana,skin:'umber',hairColor:'ink',top:'mint',bottom:'shorts',shoes:'sneakers',accessory:'glasses'},
        {...hana,hair:'tied',skin:'honey',hairColor:'auburn',top:'jacket',bottom:'skirt',shoes:'sneakers',accessory:'blossom'},
        ken, {...ken,skin:'umber',hairColor:'ink',top:'mint',bottom:'skirt',shoes:'loafers',accessory:'glasses'},
        {...ken,hair:'tied',skin:'honey',hairColor:'chestnut',top:'jacket',bottom:'shorts',shoes:'loafers',accessory:'blossom'}
      ];
      const metrics=[];
      for(const look of examples) for(const pose of poses) {
        const canvas=await composeStudent(look,pose);
        document.querySelector('main').append(canvas);
        const data=canvas.getContext('2d').getImageData(0,0,224,280).data;
        let minX=224,maxX=0,bottom=0,pixelCount=0;
        for(let i=0;i<224*280;i++) if(data[4*i+3]>140) {
          const x=i%224,y=Math.floor(i/224); minX=Math.min(minX,x);maxX=Math.max(maxX,x);bottom=Math.max(bottom,y);pixelCount++;
        }
        metrics.push({model:look.model,pose,minX,maxX,bottom,pixelCount});
      }
      // Every individual control must alter visible pixels independently from its base.
      const deltas={};
      let skinOnUniform=0;
      const base=(await composeStudent(hana,'front')).getContext('2d').getImageData(0,0,224,280).data;
      for(const [part,value] of Object.entries({model:'ken',skin:'umber',hair:'tied',hairColor:'ink',top:'jacket',bottom:'shorts',shoes:'sneakers',accessory:'glasses'})){
        const edit=(await composeStudent({...hana,[part]:value},'front')).getContext('2d').getImageData(0,0,224,280).data;
        let changed=0;
        for(let i=0;i<base.length;i+=4) {
          const delta=Math.abs(base[i]-edit[i])+Math.abs(base[i+1]-edit[i+1])+Math.abs(base[i+2]-edit[i+2])+Math.abs(base[i+3]-edit[i+3]);
          if(delta<=30)continue;
          changed++;
          const x=(i/4)%224, y=Math.floor(i/4/224);
          if(part==='skin' && x>=91 && x<=133 && y>=154 && y<=220)skinOnUniform++;
        }
        deltas[part]=changed;
      }
      return {metrics,deltas,skinOnUniform};
    });
    for(const row of result.metrics) {
      assert.ok(row.minX>2 && row.maxX<221 && row.bottom>=277 && row.bottom<=279 && row.pixelCount>9500,JSON.stringify(row));
    }
    for(const [part,delta] of Object.entries(result.deltas)) assert.ok(delta>80,part+' did not change the rendered student');
    assert.equal(result.skinOnUniform,0,'Skin paint reached the cardigan buttons or the skirt');
    const board=await page.locator('main').screenshot();
    await sharp(board).webp({quality:93}).toFile(path.join(studentDir,'sources/customization-at-140.webp'));
    const seats=await page.evaluate(async () => {
      const {composeStudent}=await import('/renderer.js');
      const names=()=>performance.getEntriesByType('resource').filter(entry=>entry.name.includes('-sit')).map(entry=>entry.name.split('/').pop()).sort();
      const before=names();
      const hana={model:'hana',skin:'peach',hair:'signature',hairColor:'original',top:'spring',bottom:'skirt',shoes:'loafers',accessory:'none'};
      const ken={...hana,model:'ken',bottom:'shorts',shoes:'sneakers'};
      const examples=[
        ['Hana · Spring',hana],
        ['Hana · Sneakers',{...hana,shoes:'sneakers',accessory:'glasses'}],
        ['Hana · Jacket',{...hana,hair:'tied',skin:'honey',hairColor:'auburn',top:'jacket',bottom:'shorts',shoes:'loafers',accessory:'blossom'}],
        ['Ken · Spring',ken],
        ['Ken · Loafers',{...ken,shoes:'loafers',hairColor:'ink',skin:'umber',top:'mint',accessory:'glasses'}],
        ['Ken · Jacket',{...ken,hair:'tied',skin:'honey',hairColor:'chestnut',top:'jacket',bottom:'skirt',shoes:'sneakers',accessory:'blossom'}],
      ];
      const main=document.querySelector('main');
      main.replaceChildren();
      main.style.cssText='display:grid;grid-template-columns:repeat(3,224px);width:672px;background:#c1d598;font:600 12px Arial,sans-serif;color:#294634';
      const pixels=(canvas)=>canvas.getContext('2d').getImageData(0,0,224,280).data;
      function bounds(image) {
        let top=280,bottom=0,leftKnee=224,rightKnee=0,x0=224,x1=0;
        for(let i=0;i<image.length/4;i++) if(image[4*i+3]>128) {
          const y=Math.floor(i/224),x=i%224;
          top=Math.min(top,y);bottom=Math.max(bottom,y);
          if(y===245) { leftKnee=Math.min(leftKnee,x);rightKnee=Math.max(rightKnee,x); }
          if(y>=273) { x0=Math.min(x0,x);x1=Math.max(x1,x); }
        }
        return {top,bottom,knee:rightKnee-leftKnee+1,footCenter:(x0+x1)/2};
      }
      const poses=[];
      for(const [label,look] of examples) {
        const group=document.createElement('figure'), caption=document.createElement('figcaption');
        group.style.cssText='margin:0;display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:center;padding:4px 0 10px';
        caption.textContent=label;caption.style.cssText='width:100%;text-align:center;padding:4px';
        const stand=await composeStudent(look,'front'), sit=await composeStudent(look,'sit');
        group.append(stand,sit,caption);main.append(group);
        poses.push({label,stand:bounds(pixels(stand)),sit:bounds(pixels(sit))});
      }
      const choices={};
      for(const base of [hana,ken]) {
        const image=pixels(await composeStudent(base,'sit'));
        for(const [part,value] of Object.entries({model:base===hana?'ken':'hana',skin:'umber',hair:'tied',hairColor:'ink',
          top:'mint',bottom:base===hana?'shorts':'skirt',shoes:base===hana?'sneakers':'loafers',accessory:'glasses'})) {
          const edited=pixels(await composeStudent({...base,[part]:value},'sit'));
          let changed=0,firstY=280,lastY=-1;
          for(let i=0;i<image.length;i+=4) {
            let delta=0;for(let c=0;c<4;c++) delta+=Math.abs(image[i+c]-edited[i+c]);
            if(delta<=30) continue;
            const y=Math.floor(i/4/224);firstY=Math.min(firstY,y); lastY=Math.max(lastY,y);changed++;
          }
          choices[base.model+'/'+part]={changed,firstY,lastY};
        }
      }
      const ink=pixels(await composeStudent({...ken,hairColor:'ink',skin:'umber'},'sit'));
      let brightestFringe=0;
      for(let y=94;y<=115;y++) for(let x=96;x<=113;x++) {
        brightestFringe=Math.max(brightestFringe,ink[(224*y+x)*4]);
      }
      return {before,after:names(),poses,choices,brightestFringe};
    });
    assert.deepEqual(seats.before,[],'Seated textures loaded before the first seated student');
    assert.deepEqual(seats.after,['hana-sit-materials.png','hana-sit.json','hana-sit.webp','ken-sit-materials.png','ken-sit.json','ken-sit.webp']);
    for(const row of seats.poses){
      assert.equal(row.sit.top-row.stand.top,52,JSON.stringify(row));
      assert.equal(row.sit.bottom,row.stand.bottom,JSON.stringify(row));
      assert.equal(row.sit.bottom,278,JSON.stringify(row));
      assert.ok(row.sit.knee-row.stand.knee>=42 && Math.abs(row.sit.footCenter-112)<=4,JSON.stringify(row));
    }
    assert.ok(seats.brightestFringe<100,'The seated black fringe contains an uncoloured highlight');
    for(const model of ['hana','ken']) for(const jacket of ['', '-jacket']) {
      const tops=[];
      for(const pose of ['front','sit']) {
        const data=await sharp(path.join(studentDir,model+'-'+pose+jacket+'.webp')).raw().toBuffer();
        const top=data.findIndex((alpha,i)=>i%4===3 && alpha>128);
        const bottom=data.findLastIndex((alpha,i)=>i%4===3 && alpha>128);
        tops.push(Math.floor(top/4/224));
        assert.equal(Math.floor(bottom/4/224),278,model+' '+pose+jacket);
      }
      assert.equal(tops[1]-tops[0],52,model+jacket+' fallback crown');
    }
    for(const [key,change] of Object.entries(seats.choices)){
      assert.ok(change.changed>80,key+' did not affect seated art');
      if(key.endsWith('/shoes')) assert.ok(change.firstY>=250,key+' changed pixels above the shoe region');
      if(key.endsWith('/bottom')) assert.ok(change.firstY>=228,key+' changed pixels above the lap');
    }
    const seatedBoard=await page.locator('main').screenshot();
    await sharp(seatedBoard).webp({quality:94}).toFile(path.join(studentDir,'sources/seated-at-140.webp'));
    console.log(JSON.stringify({browser:browser.version(),poses:result.metrics.length,changedPixels:result.deltas,skinOnUniform:result.skinOnUniform,seats}));
  } finally {await browser.close();}
}
test().catch(error=>{console.error(error);process.exitCode=1;});
