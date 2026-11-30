"""Run with python -B art/ken-picnic-pixel/build.py [reference]. Pillow only."""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from PIL import Image, ImageDraw
from pixels import Pencil, SKIN, HAIR, TOP, BOTTOM
from heads import hair_part, skin_head, expression, headdress
from clothes import coat, arm, hand, leg, trousers, shoe, bag, strap, accessory
from poses import pose, BODY, DIRECTIONS, TIMING
from finish import finish

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
PUBLIC=ROOT/'public/campus/avatars/ken-picnic/v3'
PROOF=ROOT/'docs/campus-evidence/ken-pixel'
DEFAULT={'skin':'peach','face':'bright','hair':'curtains','hairColor':'original','top':'daisy',
         'bottom':'skirt','shoes':'loafers','hat':'beret','accessory':'satchel'}
OPTIONS={'skin':list(SKIN),'face':['bright','merry','curious','dreamy'],
         'hair':['%s/%s'%(h,c) for h in ('curtains','signature','tied','curls','braids') for c in HAIR],
         'top':list(TOP),'bottom':list(BOTTOM),'shoes':['loafers','sneakers','boots'],
         'hat':['none','beret','olive','bear','bunny'],'accessory':['none','satchel','bookbag','scarf','glasses','blossom']}
SLOT={'legR':'skin','legL':'skin','shoeR':'shoes','shoeL':'shoes','pants':'bottom','sleeveR':'top','sleeveL':'top',
      'handR':'skin','handL':'skin','coat':'top','neck':'skin','strap':'accessory','bag':'accessory',
      'hairBack':'hair','head':'skin','eyes':'face','hairFront':'hair','hat':'hat','jewelry':'accessory'}
LAYERS=list(SLOT)
HEAD=('hairBack','head','eyes','hairFront','hat')

def order(d,s,action,n):
    near=BODY[d][-1]; far='L' if near=='R' else 'R'
    behind_bag=d in ('right','back-right')
    raised=action=='wave' and n in (1,2,3,4)
    order=['leg'+far,'shoe'+far,'leg'+near,'shoe'+near,'pants']
    if behind_bag:order+=['bag']
    order+=['sleeve'+far,'hand'+far,'hairBack','neck','coat','strap']
    if not behind_bag:order+=['bag']
    order+=['sleeve'+near,'hand'+near,'head','eyes','hairFront','hat','jewelry']
    if raised:
        order.remove('sleeveL');order.remove('handL')
        # The forearm comes up from behind the coat on the far profile.
        idx=order.index('head') if d in ('right','back-right') else len(order)
        order[idx:idx]=['sleeveL','handL']
    return order

def layer(name,opt,d,s):
    p=Pencil()
    if name in HEAD:
        h=s.head_direction
        if name.startswith('hair'): hair_part(p,h,*opt.split('/'),name=='hairFront')
        elif name=='head':skin_head(p,h,opt)
        elif name=='eyes':expression(p,h,opt,s.blink,s.smile)
        elif name=='hat':headdress(p,h,opt)
        # Registration of the independently drawn head block to the costume croquis.
        head=p.image.resize((98,98),Image.Resampling.NEAREST)
        img=Image.new('RGBA',(128,128));img.paste(head,(14,2+2*s.head_y))
        return finish(img,name,opt,d,s)
    i=int(name.endswith('L'))
    if name.startswith('leg'):leg(p,s,i,opt)
    elif name.startswith('shoe'):shoe(p,s,i,opt,d)
    elif name.startswith('sleeve'):arm(p,s,i,opt)
    elif name.startswith('hand'):hand(p,s,i,opt,d)
    elif name=='pants':trousers(p,s,opt,d)
    elif name=='coat':
        p.dy=s.body_y
        coat(p,d,opt)
    elif name=='neck':
        p.oval(29,23+s.body_y,7,7,SKIN[opt][2],SKIN[opt][0])
    elif name=='bag':bag(p,d,s,opt)
    elif name=='strap':strap(p,d,s,opt)
    elif name=='jewelry':accessory(p,d,s,opt)
    return finish(double(p.image),name,opt,d,s)

def default_option(name):
    slot=SLOT[name]
    return 'curtains/original' if slot=='hair' else DEFAULT[slot]

def composite(d,a,n):
    img=Image.new('RGBA',(128,128));s=pose(d,a,n)
    for name in order(d,s,a,n):img.alpha_composite(layer(name,default_option(name),d,s))
    return img

def double(im):return im.resize((im.width*2,im.height*2),Image.Resampling.NEAREST)

def png_bytes(img):
    buf=io.BytesIO();img.save(buf,format='PNG',optimize=True);return buf.getvalue()

class SourceArchive(zipfile.ZipFile):
    """Use stable member dates for reproducible, binary-editable source exports."""
    def writestr(self,name,data,compress_type=zipfile.ZIP_STORED):
        member=zipfile.ZipInfo(name,date_time=(2026,11,30,0,0,0))
        member.external_attr=0o644<<16
        super().writestr(member,data,compress_type=compress_type)

def reference():
    PUBLIC.mkdir(parents=True,exist_ok=True);PROOF.mkdir(parents=True,exist_ok=True)
    img=composite('front-right','wave',3)
    img.save(PUBLIC/'reference.png')
    board=Image.new('RGB',(384,286),'#faf5e5');draw=ImageDraw.Draw(board)
    large=img.resize((256,256),Image.Resampling.NEAREST)
    board.paste(large,(0,14),large)
    for pos,end,label in [((168,60),(228,46),'Left temple / knot pin'),((200,91),(235,94),'Left hand / wave'),
                          ((178,189),(230,187),'Left hip / case'),((128,266),(230,248),'Floor / (64, 126)')]:
        draw.line([pos,end],fill='#7c745b');draw.text((end[0]+3,end[1]-6),label,fill='#443f31')
    board.save(PROOF/'reference-key.png')

class Tiles:
    def __init__(self):
        self.images=[];self.ids={};self.placements=[[-1,0,0]];self.refs={(-1,0,0):0}

    def add(self,img):
        bounds=img.getbbox()
        if not bounds:return 0
        tile=img.crop(bounds);key=(tile.size,tile.tobytes());idx=self.ids.get(key)
        if idx is None:
            idx=len(self.images);self.ids[key]=idx;self.images.append(tile)
        placement=(idx,bounds[0],bounds[1])
        if placement not in self.refs:
            self.refs[placement]=len(self.placements);self.placements.append(list(placement))
        return self.refs[placement]

    def export(self):
        rects=[None]*len(self.images);x=y=row=0;width=2048
        for idx in sorted(range(len(rects)),key=lambda i:-self.images[i].height):
            w,h=self.images[idx].size
            if x+w>width:x=0;y+=row;row=0
            rects[idx]=[x,y,w,h];row=max(row,h);x+=w
        atlas=Image.new('RGBA',(width,y+row))
        for rect,tile in zip(rects,self.images):atlas.paste(tile,rect[:2])
        atlas.save(PUBLIC/'parts.png',optimize=True)
        return rects

def original(direction,strips,merged):
    dest=HERE/'originals';dest.mkdir(exist_ok=True)
    # Each exposure is a group, so different z-order can be edited even between
    # frames in the same row. Linked PNGs are deduplicated within the ORA archive.
    with SourceArchive(dest/(direction+'.ora'),'w') as z:
        z.writestr('mimetype','image/openraster')
        root=ET.Element('image',{'version':'0.0.3','w':'1024','h':str(128*len(TIMING)),'name':direction})
        stack=ET.SubElement(root,'stack');sources=set()
        for row,(motion,frames) in enumerate(strips.items()):
            for col,parts in enumerate(frames):
                group=ET.SubElement(stack,'stack',{'name':f'{motion} {col+1:02}'})
                for name,img in reversed(parts):
                    box=img.getbbox()
                    if not box:continue
                    tile=img.crop(box);data=png_bytes(tile);key='data/'+hashlib.sha256(data).hexdigest()[:24]+'.png'
                    if key not in sources:z.writestr(key,data);sources.add(key)
                    ET.SubElement(group,'layer',{'name':name,'src':key,'x':str(col*128+box[0]),'y':str(row*128+box[1])})
        z.writestr('stack.xml',ET.tostring(root,encoding='utf-8',xml_declaration=True),zipfile.ZIP_DEFLATED)
        z.writestr('mergedimage.png',png_bytes(merged))
        thumb=merged.copy();thumb.thumbnail((256,256),Image.Resampling.NEAREST)
        z.writestr('Thumbnails/thumbnail.png',png_bytes(thumb))

def sheet(name,rows):
    w,h=110,110;margin=89;top=30
    sheet=Image.new('RGB',(margin+w*len(TIMING[name]),top+h*8),'#f6f2e5');pen=ImageDraw.Draw(sheet)
    for n,ms in enumerate(TIMING[name]):
        pen.text((margin+n*w+8,9),f'{n+1:02}   {ms} ms',fill='#3b5144')
    for i,d in enumerate(DIRECTIONS):
        pen.text((7,top+i*h+h//2),d,fill='#3b5144')
        for n,img in enumerate(rows[d][name]):
            x,y=margin+n*w,top+i*h
            pen.rectangle((x,y,x+w-1,y+h-1),fill=['#e8ebda','#f4efdf'][(i+n)%2])
            tile=img.resize((106,106),Image.Resampling.NEAREST);sheet.paste(tile,(x+2,y+2),tile)
    sheet.save(PROOF/(name+'-sheet.png'),optimize=True)

def build():
    pool=Tiles();rows={};book={};part_sets=[];part_ids={};draw_orders=[];order_ids={}
    atlas=Image.new('RGBA',(128*sum(map(len,TIMING.values())),128*8))
    for row,d in enumerate(DIRECTIONS):
        book[d]={};rows[d]={};strips={};col=0;original_sheet=Image.new('RGBA',(1024,128*len(TIMING)))
        for aidx,(action,exposures) in enumerate(TIMING.items()):
            frames=[];thumbs=[];strips[action]=[]
            for n,_ in enumerate(exposures):
                s=pose(d,action,n);depth=order(d,s,action,n);sequence=tuple(LAYERS.index(k) for k in depth)
                if sequence not in order_ids:order_ids[sequence]=len(draw_orders);draw_orders.append(sequence)
                parts=[];defaults={};im=Image.new('RGBA',(128,128))
                for name in LAYERS:
                    choices=OPTIONS[SLOT[name]];variants=[]
                    for choice in choices:
                        painted=layer(name,choice,d,s);variants.append(pool.add(painted))
                        if choice==default_option(name):defaults[name]=painted
                    key=tuple(variants)
                    if key not in part_ids:part_ids[key]=len(part_sets);part_sets.append(key)
                    parts.append(part_ids[key])
                for name in depth:im.alpha_composite(defaults[name])
                atlas.paste(im,(col*128,row*128));original_sheet.paste(im,(n*128,aidx*128))
                strips[action].append([(name,defaults[name]) for name in depth]);thumbs.append(im)
                frames.append({'cell':[col,row],'order':order_ids[sequence],'parts':parts,'crown':im.getbbox()[1]})
                col+=1
            book[d][action]=frames;rows[d][action]=thumbs
        original(d,strips,original_sheet)
    atlas.save(PUBLIC/'ken.png',optimize=True)
    rects=pool.export()
    meta={'version':3,'renderer':'pixel-atlas','cell':[128,128],'pivot':[64,126],
          'registration':'full cells. parts placements [tileIndex, offsetX, offsetY] restore trimmed pixels within the cell',
          'leftSide':['satchel','knotPin','wavingHand'],'directions':DIRECTIONS,'durations':TIMING,
          'phaseNames':{'idle':['rest','inhale','half blink','closed blink'],
              'walk':['left contact','left weight','right passing','right pre-contact',
                      'right contact','right weight','left passing','left pre-contact'],
              'wave':['orient','raise elbow','show palm','outward peak','inward return','lower arm'],
              'sit':['settled','breath'],'dance':['step right','lift','reach','step left','lift','reach'],
              'bow':['start','incline','hold','recover']},
          'coreFrames':144,'additionalFrames':96,'atlas':'ken.png','partsAtlas':'parts.png',
          'strideWorldUnits':{d:80 if d in ('right','left') else 32 if d in ('front','back') else 56 for d in DIRECTIONS},
          'layers':LAYERS,'slots':[SLOT[k] for k in LAYERS],'options':OPTIONS,'orders':draw_orders,
          'frames':book,'partSets':part_sets,'placements':pool.placements,'rects':rects}
    (PUBLIC/'animation.json').write_text(json.dumps(meta,separators=(',',':'))+'\n',encoding='utf-8',newline='\n')
    for action in TIMING:sheet(action,rows)
    (PUBLIC/'integrity.json').write_text(json.dumps({name:hashlib.sha256((PUBLIC/name).read_bytes()).hexdigest()
        for name in ['reference.png','ken.png','parts.png','animation.json','renderer.mjs']},indent=2)+'\n',encoding='utf-8',newline='\n')
    with SourceArchive(PROOF/'ken-pixel-art.zip','w') as z:
        for f in sorted([*HERE.glob('*.py'),*HERE.glob('originals/*.ora'),*PUBLIC.glob('*')]):
            z.writestr(f.relative_to(ROOT).as_posix(),f.read_bytes(),zipfile.ZIP_DEFLATED)
        for d,clips in rows.items():
            for action,frames in clips.items():
                for n,img in enumerate(frames,1):
                    z.writestr(f'frames/{d}/{action}-{n:02}.png',png_bytes(img))
    print(f'{sum(len(v) for v in TIMING.values())*8} exposures, {len(rects)} trimmed tiles')

if __name__=='__main__':
    reference()
    if sys.argv[1:]!=['reference']:build()
