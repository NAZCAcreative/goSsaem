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
      const asset=url.pathname.match(/^\/campus\/plaza\/students\/rig\/((?:hana|ken)(?:-materials)?\.(?:webp|json|png))$/);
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
    console.log(JSON.stringify({browser:browser.version(),poses:result.metrics.length,changedPixels:result.deltas,skinOnUniform:result.skinOnUniform}));
  } finally {await browser.close();}
}
test().catch(error=>{console.error(error);process.exitCode=1;});
