// Register the four artist turnarounds at each student's waist and planted shoes.
// The runtime can then exchange clothing between the same poses at a common scale.
const path = require('node:path');
const fs = require('node:fs/promises');
const sharp = require('sharp');

const dir = path.join(__dirname, '../public/campus/plaza/students');
const out = path.join(dir, 'rig');
const width = 224, height = 280, columns = 7, rows = 4;
const poses = ['front', 'back', 'left', 'wave', 'walk-front', 'walk-back', 'walk-left'];
const limit = x => Math.max(0, Math.min(1, x));
const ramp = (x, from, to) => limit((x - from) / (to - from));
function median(values) { return values.sort((a,b) => a-b)[Math.floor(values.length/2)]; }

function landmarks(data, w, h, model, jacket) {
  let x0=w, x1=0, y0=h, y1=0;
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    if (data[(y*w+x)*4+3] < 44) continue;
    x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
  }
  const ankle=y1-(y1-y0)*.07;
  let left=w, right=0;
  for (let y=Math.ceil(ankle); y<=y1; y++) for (let x=x0; x<=x1; x++) {
    if (data[(y*w+x)*4+3]<120) continue;
    left=Math.min(left,x); right=Math.max(right,x);
  }
  const foot=(left+right+1)/2;
  const hems=[];
  for (let x=Math.round(foot)-18; x<=foot+18; x++) {
    let hem=0, gap=0;
    for (let y=Math.floor(h*.54); y<Math.floor(h*.74); y++) {
      const offset=(y*w+x)*4, r=data[offset], g=data[offset+1], b=data[offset+2];
      const cloth=jacket ? r<168 && r-g>24 && g-b>9 : model==='hana' ? r-g>58 && (r-g)>2.5*(g-b) : b-r>7;
      if(data[offset+3]>150 && cloth) { hem=y;gap=0; }
      else if(hem && ++gap>5) break;
    }
    if(hem) hems.push(hem);
  }
  return { x0:x0-2, x1:x1+2, y0:y0-1, y1:y1+1, foot, waist:median(hems) || y1-(y1-y0)*.28 };
}

async function align(sheet, pose, model, jacket, reference) {
  const box={left:(pose%4)*384,top:Math.floor(pose/4)*512,width:384,height:512};
  const pixels=await sharp(sheet).extract(box).ensureAlpha().raw().toBuffer();
  const marks=landmarks(pixels,384,512,model,jacket);
  const scale=reference ? Math.min(reference.scale*1.035,Math.max(reference.scale*.965,
    (height-reference.waist)/(marks.y1-marks.waist))) : 276/(marks.y1-marks.y0+1);
  const sourceHeight=marks.y1-marks.y0+1, sourceWidth=marks.x1-marks.x0+1;
  const scaledWidth=Math.round(sourceWidth*scale), scaledHeight=Math.round(sourceHeight*scale);
  const left=Math.round(width/2-(marks.foot-marks.x0)*scale), top=height-scaledHeight;
  let cut=await sharp(pixels,{raw:{width:384,height:512,channels:4}})
    .extract({left:marks.x0,top:marks.y0,width:sourceWidth,height:sourceHeight})
    .resize(scaledWidth,scaledHeight,{fit:'fill'}).png().toBuffer();
  if(top<0) cut=await sharp(cut).extract({left:0,top:-top,width:scaledWidth,height}).png().toBuffer();
  const data=await sharp({create:{width,height,channels:4,background:'#00000000'}})
    .composite([{input:cut,left,top:Math.max(0,top)}]).raw().toBuffer();
  return { data, waist:height-(marks.y1-marks.waist)*scale, scale };
}

// Locate pupils on the original artwork. A wire rim then follows a real eye in each walking frame.
function eyeCenters(data, model, pose) {
  if(pose===1||pose===5) return [];
  const side=pose===2||pose===6, seen=new Uint8Array(width*height), candidates=[];
  const isEye=i=>data[4*i+3]>180 && data[4*i]<112 && data[4*i+1]<75 && data[4*i+2]<67;
  for(let y=64;y<122;y++) for(let x=25;x<198;x++) {
    const seed=y*width+x;
    if (seen[seed] || !isEye(seed)) continue;
    const pending=[seed]; seen[seed]=1;
    let x0=x,x1=x,y0=y,y1=y;
    for(let i=0;i<pending.length;i++) {
      const current=pending[i], a=current%width,b=Math.floor(current/width);
      x0=Math.min(x0,a);x1=Math.max(x1,a);y0=Math.min(y0,b);y1=Math.max(y1,b);
      for(const next of [current-width,current+width,current-1,current+1]) {
        if (next>=0 && next<seen.length && !seen[next] && isEye(next)) {seen[next]=1;pending.push(next);}
      }
    }
    const w=x1-x0+1,h=y1-y0+1,cx=(x0+x1)/2,cy=(y0+y1)/2;
    if(w<4||w>16||h<7||h>18||cy<70||cy>116||w>h*1.38) continue;
    candidates.push([cx,cy,pending.length]);
  }
  candidates.sort((a,b)=>b[2]-a[2]);
  if(side) {
    const eye=candidates.filter(([x])=>x<105).sort((a,b)=>Math.abs(a[0]-80)-Math.abs(b[0]-80))[0];
    return [eye?.slice(0,2) || [model==='hana'?81:83,94]];
  }
  for(const a of candidates) for(const b of candidates) {
    if(b[0]-a[0]>24 && b[0]-a[0]<59 && Math.abs(a[1]-b[1])<8) return [a.slice(0,2),b.slice(0,2)];
  }
  return [[94,94],[132,94]];
}

// Three soft material channels preserve cheek blush, fabric texture and direction-dependent light.
const hands = {
  hana: [[[64,196],[159,196]],[[64,196],[159,196]],[[122,200]],[[65,124],[162,195]],[[81,159],[158,185]],[[61,178]],[[56,154],[158,184]]],
  ken: [[[57,196],[163,195]],[[57,196],[164,196]],[[120,197]],[[55,124],[166,196]],[[66,172],[169,186]],[[59,175]],[[51,162],[157,184]]],
};
function materials(data, model, pose, tied, jacket, waist, eyes) {
  const mask=Buffer.alloc(width*height*3), back=pose===1||pose===5;
  const eyeY=eyes[0]?.[1]||93;
  const mouthX=eyes.length===2?(eyes[0][0]+eyes[1][0])/2:eyes[0]?.[0]-11;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=y*width+x, r=data[4*i],g=data[4*i+1],b=data[4*i+2];
    if(data[4*i+3]<10)continue;
    const rg=r-g, gb=g-b;
    const hairZone=y<eyeY+(tied && model==='hana'?91:51);
    const faceShade=ramp(r,135,166)*ramp(rg,13,27)*ramp(gb,9,16);
    const skinColour=faceShade*ramp(rg-gb*.97,-4,5);
    const faceArea=!back && y>eyeY-46 && y<eyeY+39;
    const mouth=mouthX!==undefined && Math.abs(x-mouthX)<13 && y>eyeY+8 && y<eyeY+31 && rg>71;
    const pupil=r<132 && g<85 && eyes.some(([a,b])=>Math.abs(x-a)<8 && Math.abs(y-b)<9);
    const hairTone=model==='hana' ? ramp(rg,14,32)*ramp(178-r,0,25)*ramp(72-rg,0,17) :
      ramp(gb-rg*.77,0,11)*ramp(rg,21,36)*ramp(gb,22,38);
    let hair=hairZone && !mouth && !pupil ? hairTone : 0;
    if(model==='ken' && hairZone && r>g && g>b && !pupil && !mouth &&
       (y<eyeY-34 || (back && y<eyeY+33))) hair=1;
    const colorOfCloth=model==='ken' ? ramp(b-r,2,14) : ramp(rg,55,75)*ramp(rg-gb,25,48);
    const clothZone=y>eyeY+33 && y<waist+5 || pose===3 && x<80 && y>eyeY+8 && y<waist;
    const cloth=!jacket && clothZone ? colorOfCloth : 0;
    if(y>eyeY+33 && !tied) hair*=ramp(eyeY+49-y,0,13);
    if(jacket && y>eyeY+40 && (!tied || model==='ken' || x<144)) hair=0;
    let skin=0;
    const hand=hands[model][pose].some(([cx,cy])=>((x-cx)/19)**2+((y-cy)/18)**2<1);
    const skirt=(model==='hana')!==tied;
    const leg=y>=waist+(skirt?26:18) && y<253;
    if(faceArea || hand || leg) {
      skin=skinColour*(1-hair)*(1-cloth);
      if(leg) skin*=ramp(rg,32,44)*ramp(rg-gb,5,17);
      if(back && y<eyeY+52) skin=0;
      if(mouth || pupil) skin=0;
    }
    mask[i*3]=Math.round(255*skin);mask[i*3+1]=Math.round(255*hair);mask[i*3+2]=Math.round(255*cloth);
  }
  return mask;
}

async function build(model) {
  const textures=[], masks=[], detail=[], reference=[];
  for(let row=0;row<rows;row++) {
    const tied=row%2===1, jacket=row>=2;
    const source=path.join(dir,'sources',model+(tied?'-tied':'')+(jacket?'-jacket':'-spring')+'-sheet.webp');
    detail[row]=[];
    for(let col=0;col<columns;col++) {
      const item=await align(source,col,model,jacket,row?reference[col]:undefined);
      if(row===0) reference[col]={waist:item.waist,scale:item.scale};
      const eyes=eyeCenters(item.data,model,col);
      const mask=materials(item.data,model,col,tied,jacket,item.waist,eyes);
      detail[row].push({ eyes, waist:Math.min(209,Math.max(175,Math.round(item.waist)-6)) });
      const place={left:col*width,top:row*height};
      textures.push({...place,input:await sharp(item.data,{raw:{width,height,channels:4}}).png().toBuffer()});
      masks.push({...place,input:await sharp(mask,{raw:{width,height,channels:3}}).png().toBuffer()});
    }
  }
  const size={width:width*columns,height:height*rows};
  await fs.mkdir(out,{recursive:true});
  await sharp({create:{...size,channels:4,background:'#00000000'}}).composite(textures)
    .webp({quality:92,alphaQuality:100,effort:6}).toFile(path.join(out,model+'.webp'));
  await sharp({create:{...size,channels:3,background:'#000'}}).composite(masks).removeAlpha()
    .png({palette:true,colours:128,dither:0,compressionLevel:9}).toFile(path.join(out,model+'-materials.png'));
  await fs.writeFile(path.join(out,model+'.json'),JSON.stringify(detail)+'\n');
}

Promise.all(['hana','ken'].map(build)).catch(error=>{console.error(error);process.exitCode=1;});
