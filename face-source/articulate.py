"""Secondary sculpts for Mara and Nico. Input is v12's reconstructed CC0 rig.
All fields below are measured in millimetres in head-local space.
+X = performer's left. Conversion and sparse packing are offline only."""
from pathlib import Path
import numpy as np
import json,zlib

def ramp(x,lo,hi):
    a=np.clip((x-lo)/(hi-lo),0,1)
    return a*a*(3-2*a)

def bell(x,center,width):
    return np.exp(-((x-center)/width)**2)

def vectors(x,y,z):
    return np.column_stack(np.broadcast_arrays(x,y,z))

def scale(a,w):
    return a*w[:,None]

def sculpt(data,actor,part):
    skin=part=='skin'
    female=actor=='mara'
    pos=np.asarray(data['pos']).reshape(-1,3)*.01
    x,y,z=pos.T
    a=np.abs(x)
    sign=np.sign(x)
    # Actor-specific landmarks of the labial commissure, eye line, cheek.
    h=y+(44.75 if female else 52.55)
    v=y-(15.45 if female else 16.65)
    d=z-(0 if female else 9.35)
    front=ramp(d,39,72)
    def motion(key):
        return np.asarray(data[key]).reshape(-1,3)*.01
    dst={k:data[k] for k in ('pos','uv','idx')}
    if part=='teeth':
        # Align the incisal edges 4 mm below the resting lip line. The
        # stock dentures were 7 mm below, showing gum on raised vowels.
        shift=np.where(motion('open')[:,1]<-1,1.55,2.85)
        dst['pos']=np.rint((pos+vectors(0,shift,0))*100).astype(int).ravel().tolist()
    def emit(key,xyz):
        # Sparse runs keep the face bundle and JSON parsing proportional to
        # the area affected, without a runtime dictionary per vertex.
        vals=np.rint(xyz*100).astype(int)
        nz=np.flatnonzero(np.any(vals,axis=1))
        assert len(nz) and len(vals)==len(pos) and np.abs(vals).max()<2000,key
        packed=[]
        for block in np.split(nz,np.flatnonzero(np.diff(nz)>3)+1):
            lo,hi=int(block[0]),int(block[-1])+1
            packed.extend((lo,hi-lo))
            packed.extend(vals[lo:hi].ravel().tolist())
        dst[key]=packed
    def pair(key,xyz,blend=7):
        side=ramp(x,-blend,blend)
        emit(key+'Left',scale(xyz,side))
        emit(key+'Right',scale(xyz,1-side))

    if skin or part=='brows':
        arch=ramp(a,16,42)
        lift=motion('browUp')
        pair('browInnerUp',scale(lift,1-arch))
        pair('browOuterUp',scale(lift,arch))
        pair('browDown',motion('browDown'))

    if skin or part=='lashes':
        blink=motion('blink')
        pair('eyeBlink',blink)
        # Orbicularis: a smile lifts the lower rim, unlike a blink. Use the
        # original eyelash weights for accurate upper-lid differentiation.
        rim=front*bell(a,30,14)
        upper=ramp(-blink[:,1],.2,5.5)
        bottom=rim*bell(v,-5.3,5.95)*(1-ramp(v,-3,2))*(1-upper)
        fold=rim*bell(v,-10.4,2.8)
        pair('eyeSquint',blink*.235+vectors(0,2.33*bottom,1.06*bottom-.42*fold))
        top=upper*bell(v,3,7)
        pair('eyeWide',vectors(0,1.79*top-.52*bottom,-.42*top-.23*bottom))

    if skin or part=='teeth':
        jaw=motion('open')
        emit('jawOpen',jaw)
        lower=ramp(-jaw[:,1],1.4,12.5) if skin else (jaw[:,1]<-1).astype(float)
        if skin:
            lower=np.maximum(lower,.48*bell(h,-19,16)*front*bell(a,0,42))
            lower*=ramp(y,-109,-94)
        emit('jawSlide',vectors(4.9*lower,0,-x*.04*lower))
        emit('jawForward',vectors(0,0,4.65*lower))

    if skin:
        # Upper and lower lip folds meet in neutral and cannot be isolated
        # just by spatial height. Use jaw binding to determine the seam.
        edge=front*(1-ramp(a,17,35))*ramp(d+.35*a,80,96)
        lip=edge*bell(h,-.55,8)
        lowerLip=ramp(-jaw[:,1],3.8,12.2)
        upperLip=lip*(1-lowerLip)
        bottomLip=lip*lowerLip
        seal=edge*(1-ramp(np.abs(h),6,21))
        emit('mouthSeal',scale(-jaw,seal))
        pair('mouthUpperUp',vectors(.56*sign*upperLip*ramp(a,0,11),4.6*upperLip,-.96*upperLip),10)
        pair('mouthLowerDown',vectors(.72*sign*bottomLip*ramp(a,0,11),-4.88*bottomLip,-1.16*bottomLip),10)
        pair('mouthPress',vectors(-x*.035*lip,-h*.24*lip,-1.92*lip),8)
        emit('mouthRollUpper',vectors(0,-1.4*upperLip,-3.47*upperLip))
        emit('mouthRollLower',vectors(0,1.42*bottomLip,-3.65*bottomLip))
        emit('mouthShrugUpper',vectors(0,2.67*upperLip,1.51*upperLip))
        pout=lowerLip*edge*bell(h,-6,12)
        emit('mouthShrugLower',vectors(0,2.94*pout,1.2*pout))
        slide=front*(1-ramp(a,14,41))*bell(h,0,14)
        emit('mouthSlide',vectors(5.31*slide,0,-.078*x*slide))

        rounded=motion('round')
        emit('mouthFunnel',rounded)
        emit('mouthPucker',rounded*[.82,.12,.85]+vectors(-.067*x*lip,-.14*h*lip,1.62*lip))
        pair('mouthStretch',motion('wide'),9)
        pair('mouthSmile',motion('smile'),9)
        pair('mouthFrown',motion('frown'),9)
        dimple=front*bell(a,30,7.5)*bell(h,1,7.9)
        pair('mouthDimple',vectors(1.8*dimple*sign,.5*dimple,-2.42*dimple))

        # Zygoma, nasal wing and cheek folds. The pad rises toward the
        # lower eyelid without translating the tear line or lashes.
        pad=front*bell(a,36,17)*bell(v,-20,14)*(1-ramp(v,-13,-5.8))
        fold=front*bell(a,19-.31*(h-17),3.15)*bell(h,15,11)
        pair('cheekSquint',vectors(sign*.74*pad,3.69*pad,1.8*pad-.58*fold))
        air=front*bell(a,39,15)*bell(h,5,18)
        emit('cheekPuff',vectors(4.85*sign*air,0,4.13*air))
        nose=front*bell(a,13.4,8.7)*bell(h,24,10.9)
        wrinkle=front*bell(a,11,6.9)*bell(h,31,2.6)
        pair('noseSneer',vectors(.81*sign*nose,3.07*nose+1.47*upperLip,
                                 .69*nose-.55*wrinkle-.57*fold),5)
    print(actor,part,len(dst)-3,'motion channels')
    return dst

path=Path('face-rig.dat')
raw=json.loads(zlib.decompress(path.read_bytes(),-15))
for actor in ('mara','nico'):
    for part in ('skin','brows','lashes','teeth'):
        raw[actor][part]=sculpt(raw[actor][part],actor,part)
raw['rigVersion']=2
out=zlib.compress(json.dumps(raw,separators=(',',':')).encode(),9,-15)
path.write_bytes(out)
print('Packed',len(out),'bytes')
