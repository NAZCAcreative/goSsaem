"""Exposure sheets. All points are local pencil coordinates, anatomical right first.
Foot keys give the two sole centers. Each wave key gives the elbow and palm center."""
from dataclasses import dataclass

DIRECTIONS = ['front','front-left','left','back-left','back','back-right','right','front-right']
TIMING = {'idle':[2850,560,85,105], 'walk':[78,77,78,77,78,77,78,77],
          'wave':[200,240,250,480,300,230], 'sit':[900,900],
          'dance':[190,210,240,190,210,260], 'bow':[220,320,590,320]}

def pairs(text):
    return [tuple(map(int,point.split(','))) for point in text.split()]

# shoulder R/L, hip R/L, satchel center, front button seam and nearer arm.
BODY = {
 'front':       ((24,36),(40,36),(28,49),(37,49),(44,48),32,'R'),
 'front-left':  ((27,36),(40,37),(29,49),(36,50),(44,48),29,'L'),
 'left':        ((31,36),(36,37),(31,49),(34,50),(38,49),25,'L'),
 'back-left':   ((38,36),(25,37),(36,49),(29,50),(23,49),27,'L'),
 'back':        ((40,36),(24,36),(37,49),(27,49),(20,48),32,'R'),
 'back-right':  ((40,37),(27,36),(36,50),(29,49),(22,48),37,'R'),
 'right':       ((31,37),(35,36),(31,50),(34,49),(27,48),39,'R'),
 'front-right': ((24,37),(38,36),(28,50),(36,49),(43,47),35,'R'),
}

FEET = {
 'front': ('27,62 27,61 27,60 27,58 27,57 28,56 29,58 28,60','37,57 38,56 37,58 36,60 37,62 37,61 37,60 37,58'),
 'front-left': ('24,62 26,60 27,59 29,57 31,55 32,54 29,57 26,60','39,55 40,54 38,56 35,60 32,62 34,60 36,58 37,57'),
 'left': ('23,62 27,62 31,62 35,62 39,62 38,58 34,56 27,58','42,60 40,57 35,55 30,57 26,60 30,60 34,60 38,60'),
 'back-left': ('31,55 33,57 34,58 36,60 38,62 38,59 35,56 32,54','31,62 31,59 28,56 25,54 24,55 26,57 28,59 29,60'),
 'back': ('37,57 37,58 37,59 37,61 37,62 38,59 38,56 37,55','27,62 26,59 26,56 27,55 27,57 27,58 27,59 27,61'),
 'back-right': ('40,55 38,57 36,59 35,60 33,62 33,59 36,56 39,54','25,62 25,59 28,56 31,54 32,55 30,57 29,58 27,60'),
 'right': ('40,62 36,62 32,62 28,62 24,62 25,58 29,56 35,58','25,60 26,57 31,55 36,57 41,60 37,60 33,60 29,60'),
 'front-right': ('32,62 30,60 29,59 27,57 25,55 24,54 27,57 30,60','33,55 32,54 34,56 37,60 40,62 38,60 36,58 35,57'),
}
WAVE = {
 'front': ('42,43 44,39 45,36 47,34 45,35 43,40','43,48 46,37 46,31 49,28 45,29 44,42'),
 'front-left': ('43,43 44,39 44,35 45,34 43,35 43,40','43,48 46,37 44,30 47,27 43,29 44,42'),
 'left': ('37,43 33,40 24,36 22,35 23,36 32,41','37,48 30,38 15,31 12,28 15,30 30,43'),
 'back-left': ('22,43 21,39 20,35 18,34 20,36 22,41','22,48 18,37 18,30 15,28 19,29 22,43'),
 'back': ('21,42 19,39 18,35 16,34 18,35 20,41','20,47 17,37 17,30 13,28 18,29 19,43'),
 'back-right': ('24,42 22,38 21,35 19,34 21,35 23,41','24,46 19,36 18,30 15,28 19,29 23,43'),
 'right': ('38,42 41,39 43,36 45,34 43,35 39,41','38,46 43,37 46,31 49,28 46,29 41,43'),
 'front-right': ('40,43 43,39 44,36 46,34 45,35 42,41','41,47 45,37 46,30 49,27 46,28 43,43'),
}
REST = {
 'front':((27,62),(37,62)), 'front-left':((28,61),(36,62)), 'left':((32,60),(34,62)),
 'back-left':((36,60),(28,62)), 'back':((37,62),(27,62)), 'back-right':((36,62),(28,60)),
 'right':((31,62),(34,60)), 'front-right':((28,62),(37,61)),
}
WALK = {d:tuple(map(pairs,v)) for d,v in FEET.items()}
GREETING = {d:tuple(map(pairs,v)) for d,v in WAVE.items()}
# Right arm counter-swing vectors, keyed from the shoulder rather than the image.
SWING = {'front':(0,3),'front-left':(-3,2),'left':(-5,0),'back-left':(-3,-2),
         'back':(0,-3),'back-right':(3,-2),'right':(5,0),'front-right':(3,2)}

@dataclass
class Pose:
    feet: list
    arms: list
    hips: list
    body_y: int
    head_y: int
    bag: tuple
    blink: int
    smile: bool
    palm: int
    head_direction: str

def pose(d, action, n):
    sr,sl,hr,hl,bag,_,_ = BODY[d]
    body_y=head_y=blink=palm=0
    bx,by=bag
    feet=list(REST[d])
    arms=[]
    for x,y in [sr,sl]:
        edge=1 if x>=32 else -1
        arms.append(((x,y),(x+edge*2,y+5),(x+edge*2,y+10)))
    head_direction=d
    if action=='idle':
        body_y=-int(n==1)
        blink=max(0,n-1)
        by-=int(n==2)
        if n==3 and d.startswith('back'):
            s,e,w=arms[1];arms[1]=(s,(e[0]-1,e[1]),(w[0]-1,w[1]+1))
            bx-=1
    elif action=='walk':
        # The drawing tables store anatomical R/L. Expose left-foot contact at frame zero.
        n=(n+4)%8
        feet=[WALK[d][0][n],WALK[d][1][n]]
        body_y=[0,1,0,0,0,1,0,0][n]
        step=[-1,-.6,0,.6,1,.6,0,-.6][n]
        vx,vy=SWING[d]
        for i,(s,e,w) in enumerate(arms):
            k=step*(-1 if i else 1)
            arms[i]=(s,(e[0]+round(k*vx*.5),e[1]+round(k*vy*.5)),(w[0]+round(k*vx),w[1]+round(k*vy)-int(abs(k)==1)))
        bx += round([-.6,-1,-.6,0,.6,1,.6,0][n]*vx*.34)
        by += [0,0,1,0,0,-1,0,1][n]
    elif action=='wave':
        arms[1]=(sl,GREETING[d][0][n],GREETING[d][1][n])
        palm=n
        if n==0:
            head_direction={'front':'front-right','back':'back-right','left':'front-left','right':'front-right'}.get(d,d)
    elif action=='sit':
        body_y=head_y=6
        sign=-1 if 'left' in d else 1 if 'right' in d else 0
        feet=[(x+sign*5+(-2 if i==0 else 2),61-i) for i,(x,y) in enumerate(feet)]
        arms=[(s,(e[0],e[1]+1),((w[0]+32)//2,w[1]-2)) for s,e,w in arms]
        blink=n; by+=4+n
        if n:
            s,e,w=arms[1];arms[1]=(s,(e[0]+1,e[1]),(w[0]+1,w[1]-1))
    elif action=='bow':
        body_y=[0,2,4,1][n];head_y=[1,4,7,2][n]
        arms=[(s,(e[0],e[1]),((w[0]+32)//2,w[1])) for s,e,w in arms]
        blink=int(n in (1,2))*2;by+=body_y//2
    elif action=='dance':
        body_y=[0,-1,1,0,-1,1][n]; head_y=[0,-1,0,0,-1,0][n]
        feet=[(x+[-2,-3,-1,2,3,1][n],y-([0,4,2,0,0,0] if i==0 else [0,0,0,0,4,2])[n]) for i,(x,y) in enumerate(feet)]
        for i,(s,e,w) in enumerate(arms):
            sign=1 if s[0]>=32 else -1
            lift=([5,10,13,5,1,0] if i==0 else [5,1,0,5,10,13])[n]
            arms[i]=(s,(e[0]+sign*3,e[1]-lift//2),(w[0]+sign*5,w[1]-lift))
        bx += [-1,-1,0,1,1,0][n]
    arms=[tuple((x,y+body_y) for x,y in arm) for arm in arms]
    return Pose(feet,arms,[(hr[0],hr[1]+body_y),(hl[0],hl[1]+body_y)],body_y,head_y,(bx,by),
                blink,action in ('wave','dance'),palm,head_direction)
