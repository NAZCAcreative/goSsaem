"""Decode the published textures and editable sources; verify registration against the stage."""
import hashlib
import io
import json
import math
import zipfile
from xml.etree import ElementTree as ET
from PIL import Image, ImageChops
from build import DEFAULT, DIRECTIONS, HERE, PUBLIC, PROOF, TIMING
from poses import pose

atlas=Image.open(PUBLIC/'ken.png').convert('RGBA')
parts=Image.open(PUBLIC/'parts.png').convert('RGBA')
meta=json.loads((PUBLIC/'animation.json').read_text())
for name,digest in json.loads((PUBLIC/'integrity.json').read_text()).items():
    contents=(PUBLIC/name).read_bytes()
    if name.endswith(('.json','.mjs')):
        assert b'\r\n' not in contents,(name,'Git ships LF line endings')
    assert hashlib.sha256(contents).hexdigest()==digest,(name,'release checksum')
size=meta['cell'][0]
report={'core':0,'additional':0,'distinctByDirection':{},'standingSoleRows':{},
        'walkCrownRangeNativePixels':{},'waveHandEyeOverlapPixels':{},'contactDriftWorldUnits':{},
        'editableFiles':{},'pixelsMatchedCanonicalAtlas':0,'bagAndHair':{}}
def tile(frame,layer,option=None):
    i=meta['layers'].index(layer);slot=meta['slots'][i]
    opt=option or ('curtains/original' if slot=='hair' else DEFAULT[slot])
    idx=meta['options'][slot].index(opt)
    loc=meta['partSets'][frame['parts'][i]][idx]
    idx,dx,dy=meta['placements'][loc]
    result=Image.new('RGBA',(size,size))
    if idx>=0:
        x,y,w,h=meta['rects'][idx]
        assert x+w<=parts.width and y+h<=parts.height and dx+w<=size and dy+h<=size
        result.paste(parts.crop((x,y,x+w,y+h)),(dx,dy))
    return result

for d in DIRECTIONS:
    report['distinctByDirection'][d]={}
    crowns=[];overlaps=[];soles=set()
    with zipfile.ZipFile(HERE/'originals'/(d+'.ora')) as archive:
        assert archive.read('mimetype')==b'image/openraster'
        stack=ET.fromstring(archive.read('stack.xml')).find('stack')
        groups={g.attrib['name']:g for g in stack}
        assert len(groups)==30
        preview=Image.open(io.BytesIO(archive.read('mergedimage.png'))).convert('RGBA')
        for row,(a,times) in enumerate(TIMING.items()):
            seen=set()
            for n,frame in enumerate(meta['frames'][d][a]):
                x,y=(v*size for v in frame['cell'])
                expected=atlas.crop((x,y,x+size,y+size))
                look=Image.new('RGBA',(size,size))
                for idx in meta['orders'][frame['order']]:look.alpha_composite(tile(frame,meta['layers'][idx]))
                assert look.tobytes()==expected.tobytes(),(d,a,n,'compositor')
                native=Image.new('RGBA',(size,size))
                for entry in reversed(groups[f'{a} {n+1:02}'].findall('layer')):
                    data=entry.attrib
                    part=Image.open(io.BytesIO(archive.read(data['src']))).convert('RGBA')
                    native.alpha_composite(part,(int(data['x'])-n*size,int(data['y'])-row*size))
                assert native.tobytes()==expected.tobytes(),(d,a,n,'editable layers')
                assert preview.crop((n*size,row*size,(n+1)*size,(row+1)*size)).tobytes()==expected.tobytes()
                report['pixelsMatchedCanonicalAtlas']+=1
                box=look.getbbox()
                assert 0<box[0]<box[2]<size and 0<box[1]<box[3]<=size,(d,a,n,box)
                assert frame['crown']==box[1]
                seen.add(hashlib.sha256(look.tobytes()).hexdigest())
                report['core' if a in ('walk','idle','wave') else 'additional']+=1
                if a in ('idle','wave'):soles.add(box[3]-1)
                if a=='walk':crowns.append(box[1])
                if a=='wave' and n in (2,3,4):
                    eyes=tile(frame,'eyes').getchannel('A')
                    overlap=ImageChops.multiply(eyes,tile(frame,'handL').getchannel('A'))
                    overlaps.append(sum(overlap.histogram()[1:]))
            report['distinctByDirection'][d][a]=len(seen)
            assert len(seen)==len(times),(d,a,'duplicate frames',len(seen))
        report['editableFiles'][d]=len(groups)
    report['waveHandEyeOverlapPixels'][d]=max(overlaps)
    assert not max(overlaps),(d,'hand across the gaze',overlaps)
    report['standingSoleRows'][d]=sorted(soles)
    assert len(soles)==1 and next(iter(soles))+1==meta['pivot'][1]
    report['walkCrownRangeNativePixels'][d]=max(crowns)-min(crowns)
    assert max(crowns)-min(crowns)<=1
    standing=meta['frames'][d]['idle'][0]
    draw_order=[meta['layers'][i] for i in meta['orders'][standing['order']]]
    without_bag=Image.new('RGBA',(size,size));with_bag=without_bag.copy();bare=without_bag.copy()
    for part_name in draw_order:
        img=tile(standing,part_name);with_bag.alpha_composite(img)
        if part_name!='bag':without_bag.alpha_composite(img)
        if part_name!='hat':bare.alpha_composite(img)
    bx0,_,bx1,_=tile(standing,'bag').getbbox()
    screen_side='left' if (bx0+bx1)/2<meta['pivot'][0] else 'right'
    assert screen_side==('left' if d.startswith('back') or d=='right' else 'right')
    red,green,blue,alpha=ImageChops.difference(with_bag,without_bag).split()
    changed=ImageChops.lighter(ImageChops.lighter(red,green),ImageChops.lighter(blue,alpha))
    bag_pixels=sum(changed.histogram()[1:])
    if d.startswith('back'):assert bag_pixels>=30,(d,'rear case silhouette',bag_pixels)
    hair=tile(standing,'hairBack');hair.alpha_composite(tile(standing,'hairFront'))
    assert hair.getchannel('A').crop((61,23,67,27)).getextrema()==(255,255),(d,'bare crown')
    report['bagAndHair'][d]={'bagScreenSide':screen_side,'visibleBagPixels':bag_pixels,
                            'bareCrownRow':bare.getbbox()[1],'coveredCrownRow':with_bag.getbbox()[1]}
    # Endpoints of each support phase, using the actual rendered CSS/world size and
    # the controller's vertical ground projection. Values are the residual in world pixels.
    theta={'front':0,'front-left':-45,'left':-90,'back-left':-135,'back':180,
           'back-right':135,'right':90,'front-right':45}[d]*math.pi/180
    dx,dy=math.sin(theta),math.cos(theta)
    length=math.hypot(dx,dy/.82);travel=meta['strideWorldUnits'][d]/2
    drift=[]
    for i,start,end in [(1,0,4),(0,4,0)]:
        a,b=pose(d,'walk',start).feet[i],pose(d,'walk',end).feet[i];scale=167.5*.97/64
        drift.append(round(math.hypot((b[0]-a[0])*scale+dx*travel/length,(b[1]-a[1])*scale+dy*travel/length),2))
    report['contactDriftWorldUnits'][d]=drift
    assert max(drift)<1.5,(d,'planted sole residual',drift)
assert (report['core'],report['additional'])==(144,96)
with zipfile.ZipFile(PROOF/'ken-pixel-art.zip') as kit:
    frames=[p for p in kit.namelist() if p.startswith('frames/')]
    assert len(frames)==240
    for name in frames:
        _,d,filename=name.split('/')
        action,number=filename[:-4].split('-')
        x,y=(p*size for p in meta['frames'][d][action][int(number)-1]['cell'])
        cell=Image.open(io.BytesIO(kit.read(name))).convert('RGBA')
        assert cell.tobytes()==atlas.crop((x,y,x+size,y+size)).tobytes()
    report['individualTransparentPngs']=len(frames)
(PROOF/'frame-audit.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(f"Verified {report['pixelsMatchedCanonicalAtlas']} editable, atlas and equipped exposures")
