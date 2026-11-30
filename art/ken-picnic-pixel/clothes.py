"""Body, jointed limbs, fabric, socks, shoe lasts, bag gussets and hardware."""
from pixels import SKIN, TOP, BOTTOM, IVORY, LEATHER
from poses import BODY

# Sleeve openings, waist, center overlap and near/far contours are inked for each view.
COATS={
 'front':('25,28 29,26 32,28 35,26 39,28 40,32 39,37 41,40 39,42 24,42 23,40 25,36 24,32',32),
 'front-right':('25,28 30,26 34,27 36,26 39,28 40,31 39,35 41,40 39,42 24,42 23,40 25,36 24,32',35),
 'right':('27,28 31,26 36,27 39,29 39,32 40,36 40,40 38,42 26,42 24,40 26,35 25,31',38),
 'back-right':('25,28 29,27 36,26 40,28 41,31 39,35 41,40 39,42 24,42 24,39 26,35 24,32',38),
 'back':('24,28 28,27 30,26 35,26 39,28 41,31 39,36 41,40 39,42 25,42 23,40 25,35 23,32',32),
 'back-left':('23,30 26,27 30,26 35,27 39,28 40,31 39,36 40,40 38,42 24,42 23,40 25,35',27),
 'left':('25,30 28,27 34,26 38,28 39,31 38,36 40,40 38,42 26,42 24,40 25,35',26),
 'front-left':('24,30 27,27 30,26 33,28 36,26 39,28 40,32 38,36 40,40 39,42 25,42 23,40 25,36',29),
}
def coat(p,d,kind):
    edge,shade,mid,base,light=TOP[kind]; outline,seam=COATS[d]
    p.shape(outline,base,edge)
    p.line('26,32 27,35 25,39',mid,2)
    p.line('38,31 37,36 39,39',mid,2)
    p.line('25,40 29,41 37,41 39,40',shade,2)
    for x in range(26,39,2): p.line([(x,39),(x,40)],mid)
    if d.startswith('back'):
        p.line('27,29 30,30 35,30 38,28',shade)
        p.line('28,28 31,29 35,29',IVORY[2])
        p.line('29,32 30,36',light)
        return
    p.line([(seam-1,31),(seam,39)],shade)
    p.line([(seam,32),(seam+1,38)],light)
    for y in (33,36,39):
        p.dot(seam,y,edge);p.dot(seam,y-1,IVORY[2])
    collar_x=seam+3 if d=='left' else seam-6
    p.shape([(collar_x,28),((collar_x+seam)//2,26),(seam-1,27),(seam,29),((collar_x+seam)//2,31)],IVORY[2],IVORY[0])
    if d not in ('left','right'):
        p.shape([(seam,29),(seam+2,26),(seam+4,27),(seam+4,29),(seam+2,31)],IVORY[3],IVORY[0])
    if kind in ('daisy','varsity') and not d=='right':
        x,y=seam+3,33
        p.line([(x-1,y),(x+1,y)],IVORY[3]);p.line([(x,y-1),(x,y+1)],IVORY[3]);p.dot(x,y,'#b78141')
    if kind=='sailor': p.line([(seam-5,28),(seam,32),(seam+3,28)],'#55657a')
    if kind=='jacket': p.line([(seam-4,36),(seam-2,35)],'#4f656d')

def tube(p,points,width,edge,base,mid):
    p.line(points,edge,width+2)
    for x,y in points[1:-1]: p.oval(x-width//2-1,y-width//2-1,width+2,width+2,edge)
    p.line(points,base,width)
    for x,y in points[1:-1]: p.oval(x-width//2,y-width//2,width,width,base)
    p.line([(x-1,y) for x,y in points],mid)

def arm(p,pose,i,kind):
    edge,shade,mid,base,light=TOP[kind]
    s,e,w=[(x,y-7) for x,y in pose.arms[i]]
    cuff=(round((w[0]*3+e[0])/4),round((w[1]*3+e[1])/4))
    tube(p,[s,e,cuff],5,edge,base,light)
    p.line([(e[0]+1,e[1]),(cuff[0]+1,cuff[1])],mid,2)
    p.oval(cuff[0]-2,cuff[1]-1,5,3,shade)
    p.line([(cuff[0]-1,cuff[1]-1),(cuff[0]+1,cuff[1]-1)],light)

def hand(p,pose,i,tone,d):
    edge,shade,low,base,light,blush=SKIN[tone]
    x,y=pose.arms[i][2];y-=7
    wave=pose.palm if i==1 else 0
    if wave in (2,3,4):
        # Thumb and finger fan change at both turns of the wrist.
        fingers={2:[(-2,0),(-3,-2),(-2,-3),(-1,-2),(0,-5),(1,-5),(1,-2),(2,-5),(3,-4),(3,-2),(4,-3),(4,-1),(2,2),(0,3),(-2,2)],
                 3:[(-2,0),(-3,-3),(-2,-4),(0,-2),(1,-5),(2,-5),(2,-2),(4,-4),(5,-3),(4,-1),(6,-2),(5,0),(2,3),(-1,3)],
                 4:[(-3,-1),(-4,-3),(-3,-4),(-2,-3),(-2,-5),(-1,-5),(0,-3),(0,-5),(1,-5),(2,-2),(3,-3),(4,-2),(2,1),(0,3),(-2,2)]}[wave]
        p.shape([(x+a,y+b) for a,b in fingers],base,edge)
        p.line([(x-1,y),(x,y+1),(x+2,y-1)],low if not d.startswith('back') else light)
        p.dot(x+1,y-2,light)
    else:
        p.oval(x-2,y-1,5,6,base,edge)
        p.line([(x-1,y),(x-1,y+2)],light);p.dot(x+1,y+3,low)

def leg(p,pose,i,tone):
    edge,shade,low,base,light,_=SKIN[tone]
    hx,hy=pose.hips[i];x,y=pose.feet[i]
    knee=((hx+x)//2, (hy-4+y-4)//2)
    tube(p,[(hx,hy-5),knee,(x,y-3)],4,edge,base,light)
    p.line([(x,y-9),(x,y-4)],IVORY[0],6)
    p.line([(x,y-9),(x,y-4)],IVORY[2],4)
    p.line([(x-1,y-8),(x-1,y-5)],IVORY[3])
    p.line([(x+1,y-8),(x+1,y-5)],IVORY[1])

def trousers(p,pose,kind,d):
    edge,shade,base,light=BOTTOM[kind]
    y=pose.body_y
    p.shape([(25,40+y),(39,40+y),(39,45+y),(35,47+y),(29,47+y),(24,45+y)],base,edge)
    for i in ([0,1] if BODY[d][-1]=='L' else [1,0]):
        hx,hy=pose.hips[i]; x,_=pose.feet[i]; hem=(hx*2+x)//3
        length=3 if kind in ('cocoa','denim') else 0
        p.shape([(hx-3,42+y),(hx+3,42+y),(hem+3,48+y+length),(hem+2,49+y+length),(hem-4,49+y+length)],base,edge)
        p.line([(hx-2,43+y),(hem-3,47+y+length)],light)
        p.line([(hem-3,48+y+length),(hem+2,48+y+length)],shade)
    if d.startswith('back'):p.line([(29,42+y),(29,44+y),(32,44+y)],shade)

def shoe(p,pose,i,kind,d):
    x,y=pose.feet[i]
    side=1 if 'right' in d else -1 if 'left' in d else 0
    if kind=='loafers': edge,shade,base,light,glint=LEATHER
    elif kind=='sneakers':edge,shade,base,light,glint=('#665e53','#a69c86','#ded3b8','#f8edd3','#fff9dd')
    else:edge,shade,base,light,glint=('#45383a','#644b44','#876954','#b28a65','#dcc292')
    toe=x+side*3
    p.shape([(x-2,y-5),(x+2,y-5),(x+3,y-3),(max(x+2,toe+2),y-3),(max(x+3,toe+3),y-2),
             (max(x+3,toe+3),y-1),(max(x+2,toe+2),y),(min(x-3,toe-3),y),(min(x-3,toe-3),y-2)],base,edge)
    p.line([(min(x-2,toe-2),y-1),(max(x+2,toe+2),y-1)],shade)
    if d!='back':p.line([(toe-2,y-3),(toe,y-3),(toe+1,y-2)],light)
    if kind=='boots':p.box(x-2,y-7,5,4,shade);p.line([(x-1,y-6),(x-1,y-4)],light)
    if kind=='sneakers':p.line([(x-2,y),(max(x+2,toe+2),y)],glint)

def bag(p,d,pose,kind):
    if kind not in ('satchel','bookbag'):return
    x,y=pose.bag;y-=5
    side=1 if x>32 else -1
    far=d in ('right','back-right')
    width=2 if far else 3 if d in ('left','back') else 4
    e,s,m,l,g=LEATHER if kind=='satchel' else ('#51483d','#776747','#a18d62','#c0a77a','#e8d4a0')
    p.shape([(x-width,y-3),(x-width+1,y-5),(x+width-1,y-5),(x+width+1,y-3),(x+width+1,y+2),(x+width-1,y+5),(x-1,y+5),(x-width,y+3),(x-width-1,y+1)],m,e)
    p.line([(x+side*width,y-3),(x+side*width,y+2),(x+side*(width-1),y+3)],s,2)
    p.shape([(x-width,y-3),(x+width-1,y-4),(x+width-1,y-1),(x,y+1),(x-width,y)],s,e)
    p.line([(x-width+1,y-3),(x+width-2,y-4)],l)
    p.box(x-1,y,2,3,g);p.dot(x,y+1,s)

def strap(p,d,pose,kind):
    if kind not in ('satchel','bookbag'): return
    # The cross-body strap runs across the chest, sections disappear behind the
    # shoulder blade/arm or into the case in the profile and rear drawings.
    if d=='back':return
    paths={'front':[(24,28),(31,34),(40,41)],'front-right':[(26,28),(32,33),(40,40)],
           'front-left':[(26,28),(31,33),(40,41)],'right':[(30,28),(35,32),(37,34)],
           'left':[(26,29),(30,34),(36,41)],'back-right':[(38,28),(37,30)],
           'back-left':[(36,28),(37,29)]}
    pts=[(x,y+pose.body_y) for x,y in paths[d]]
    p.line(pts,LEATHER[0],3);p.line(pts,LEATHER[2])
    if d.startswith('front'):
        x,y=pts[1];p.box(x-1,y-1,3,3,LEATHER[4]);p.dot(x,y,LEATHER[1])

def accessory(p,d,pose,kind):
    if kind=='scarf':
        y=pose.body_y;p.shape([(26,27+y),(37,27+y),(36,30+y),(30,31+y),(29,35+y),(26,34+y),(28,30+y)],'#a85142','#713e38')
    if kind=='blossom':
        x=23 if 'right' in d else 39;y=19+pose.head_y
        p.oval(x-2,y-2,5,5,'#e8a8a1','#a26f69');p.dot(x,y,'#f8dea0')
    if kind=='glasses' and not d.startswith('back'):
        x=24 if 'left' in d else 28 if 'right' in d else 26;y=20+pose.head_y
        p.pen.rectangle((x,y,x+4,y+3),outline='#765340')
        if d not in ('left','right'):p.line([(x+4,y+1),(x+7,y+1)],'#765340');p.pen.rectangle((x+7,y,x+10,y+3),outline='#765340')
