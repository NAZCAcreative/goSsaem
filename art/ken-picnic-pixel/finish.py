"""Final 128-grid pencil marks: eyelids, curls, corduroy ribs, knitted cuffs and leather."""
from PIL import ImageDraw
from heads import CAP, VIEWS
from pixels import SKIN, HAIR, TOP, BOTTOM, LEATHER
from clothes import COATS

# Curls spiral inward with their tips visible in front of the ear.
CURLS={
 'front-right':[(20,22,1),(26,18,1),(36,15,-1),(44,18,-1)],
 'front':[(19,24,1),(26,19,1),(36,17,-1),(44,24,-1)],
 'front-left':[(43,23,-1),(36,18,-1),(27,16,1),(19,18,1)],
 'left':[(40,24,-1),(34,22,-1),(28,16,1),(21,16,1)],
 'right':[(21,24,1),(28,22,1),(36,16,-1),(44,16,-1)],
 'back':[(19,25,1),(26,29,1),(35,28,-1),(43,25,-1)],
 'back-left':[(21,24,1),(29,27,1),(37,28,-1),(44,24,-1)],
 'back-right':[(19,24,1),(26,28,1),(35,27,-1),(42,24,-1)]}

def finish(im,name,opt,d,s):
    pen=ImageDraw.Draw(im)
    h=s.head_direction
    def head(x,y):
        return (14+round(x*98/64),2+s.head_y*2+round(y*98/64))
    def strand(pts,color,width=1):pen.line([head(x,y) for x,y in pts],fill=color,width=width)
    if name=='head' and not h.startswith('back'):
        edge,shadow,low,base,light,blush=SKIN[opt]
        # A stepped jaw shadow and flush follow the turned cheek.
        mask=im.getchannel('A')
        side=1 if h in ('front-right','right') else -1 if 'left' in h else 0
        for x,y in [(31+side*4,32),(34+side*4,31),(37+side*4,30)]:
            strand([(x-2,y+1),(x,y+1),(x+2,y)],low,2)
        nose=VIEWS[h][6]
        if nose:
            x,y=nose
            strand([(x-1,y-1),(x,y-1)],light,2)
        im.putalpha(mask)
    if name=='hairFront':
        _,color=opt.split('/');dark,shade,mid,base,light,glint=HAIR[color]
        for x,y,sign in CURLS[h]:
            def curl(pts,c,w):
                strand([(x+sign*a,y+b) for a,b in pts],c,w)
            curl([(3,-5),(2,-3),(2,0),(0,2),(-2,2),(-4,0)],shade,3)
            curl([(2,-5),(1,-3),(1,0),(-1,1),(-3,0)],light,2)
            curl([(1,-3),(0,-1),(-1,0)],glint,1)
        if opt.startswith('curtains') and h in ('front-right','front','front-left','right','left'):
            x,y,sign={'front-right':(21,27,1),'front':(21,27,1),'front-left':(41,27,-1),
                      'right':(25,28,1),'left':(40,28,-1)}[h]
            curl_tip=[(x+2*sign,y-3),(x+sign,y),(x-2*sign,y+2),(x-5*sign,y+2),(x-6*sign,y)]
            strand(curl_tip,shade,4);strand([(a,b-1) for a,b in curl_tip],base,3)
            strand(curl_tip[1:-1],light,1)
    if name=='eyes' and VIEWS[h][5] and s.blink<2:
        for x,y,w in VIEWS[h][5]:
            px,py=head(x,y);width=round(w*1.5);height=3 if s.blink==1 or opt=='dreamy' else 6
            if opt=='merry' and s.smile:continue
            pen.rectangle((px,py,px+width-1,py+height-1),fill='#f8e1be')
            pen.ellipse((px+1,py,px+width-1,py+height-1),fill='#583f35')
            pen.line([(px-1,py+1),(px+1,py-1),(px+width-2,py-1),(px+width,py+1)],fill='#573b34')
            if height>3:
                pen.point((px+2,py),fill='#fff5d5');pen.point((px+width-2,py+height-2),fill='#d59a51')
    if name=='hat' and opt in ('beret','olive'):
        # Gold four-loop knot. Only the portion facing the viewer catches the light.
        pin=CAP[h][3]
        if pin:
            x,y=head(pin[0]-1,pin[1]-1) if h=='front-right' else head(*pin)
            for dx,dy in ((-2,0),(0,-2),(2,0),(0,2)):
                pen.ellipse((x+dx-1,y+dy-1,x+dx+1,y+dy+1),outline='#edba63')
            pen.point((x,y),fill='#fff0aa')
    if name=='coat':
        edge,shade,mid,base,light=TOP[opt];y=s.body_y*2;seam=COATS[d][1]*2
        for x in (52,55,58,61,64,67,70,73,76):
            pen.line([(x,79+y),(x,81+y)],fill=mid)
        for x in (54,56,74):
            pen.line([(x,68+y),(x-1,72+y),(x-1,75+y)],fill=mid)
        if not d.startswith('back'):
            for yy in (65,72,77):
                pen.point((seam+1,yy+y),fill='#ffebac');pen.point((seam+2,yy+y+2),fill=edge)
    if name.startswith('shoe') and opt=='loafers':
        x,y=s.feet[int(name.endswith('L'))];x*=2;y*=2
        side=1 if 'right' in d else -1 if 'left' in d else 0
        pen.line([(x-3,y-6),(x,y-7),(x+3,y-6)],fill=LEATHER[1],width=2)
        pen.line([(x-2,y-6),(x,y-6)],fill=LEATHER[3])
        pen.line([(x+side*4-2,y-3),(x+side*4,y-4),(x+side*4+2,y-4)],fill=LEATHER[3])
    return im
