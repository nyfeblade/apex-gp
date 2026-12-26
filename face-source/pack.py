from model import *
import glob,sys
from pathlib import Path
def shape(name):
 if name in ['eye','eyebrows']:
  pass
 return target(name)
def both(name):
 return target(name.replace('SIDE','left'))+target(name.replace('SIDE','right'))
motions={
 'open':shape('mouth-open')*.51+shape('mouth-parling')*.34,
 'round':shape('mouth-pursing')*.73+shape('mouth-protusion')*.14,
 'wide':shape('mouth-retraction')*.66+shape('mouth-corner-puller')*.22,
 'blink':both('eye-SIDE-closure')*.94,
 'browUp':both('eyebrows-SIDE-up'),
 'browDown':both('eyebrows-SIDE-down')*.72,
 'smile':shape('mouth-corner-puller')*.9+shape('mouth-elevation')*.17,
 'frown':shape('mouth-depression')*.7,
}
atlas=[
 [1296,350,750,1420,0,0],
 [1534,1750,375,292,753,0],
 [521,35,520,211,753,300],
 [8,736,321,218,753,525],
]
def remap(tex):
 coords=np.array([[2048,0],[0,-2048]])
 vs=tex@coords+[0,2048]
 out=np.zeros(vs.shape)
 assigned=np.zeros(len(vs))
 for left,top,width,height,x,y in atlas:
  hits=(vs[:,0]>left)&(vs[:,0]<left+width)&(vs[:,1]>top)&(vs[:,1]<top+height)
  out[hits]=((vs[hits]-[left,top]+[x,y])/[1274,1420])
  assigned[hits]=1
 if assigned.sum()!=len(vs):
  missing=vs[assigned==0];print('miss',len(missing),missing.min(0),missing.max(0))
 out[:,1]=1-out[:,1];return out
def refine(p,quads,tex,uvquads):
 n=len(p);nf=len(quads)
 vfaces=np.mean(p[quads],axis=1)
 f=quads.flatten();b=np.roll(quads,-1,axis=1).flatten()
 es=np.sort(np.stack([f,b]).T,axis=1)
 edges,ei,idx,count=np.unique(es,axis=0,return_index=True,return_inverse=True,return_counts=True)
 ne=len(edges);mid=p[edges].mean(1);ep=mid*2
 np.add.at(ep,idx,vfaces.repeat(4,axis=0))
 ep/=4;ep[count!=2]=mid[count!=2]
 new=p.copy();ad=np.zeros(p.shape);degree=np.bincount(f,minlength=n)
 np.add.at(ad,f,vfaces.repeat(4,axis=0)+mid[idx]*2)
 d=np.maximum(1,degree[:,None])
 new=(ad/d+(d-3)*p)/d;new[degree<3]=p[degree<3]
 pos=np.vstack([new,ep,vfaces])
 def split(q,e,off):
  return np.stack((q,e,np.full_like(q,off)+np.arange(nf)[:,None],np.roll(e,1,axis=1)),axis=2).reshape(-1,4)
 ff=split(quads,idx.reshape(-1,4)+n,n+ne)
 t=tex[uvquads]
 tt=np.concatenate([tex,((t+np.roll(t,-1,axis=1))/2).reshape(-1,2),t.mean(1)])
 tt,ui=np.unique(tt,axis=0,return_inverse=True);uf=ui[split(uvquads,np.arange(uvquads.size).reshape(-1,4)+len(tex),len(tex)+uvquads.size)]
 return pos,ff,tt,uf
def obj(name):
 lines=open(name+'.obj').readlines()
 uv=np.array([[float(x) for x in l.split()[1:3]] for l in lines if l.startswith('vt ')])
 faces=np.array([[[int(q)-1 for q in x.split('/')[:2]] for x in l.split()[1:]] for l in lines if l.startswith('f ')])
 return uv,faces
def attach(name,vals):
 b=vals[:,:3]
 lines=open(name+'.mhclo').read().splitlines()
 scale=np.ones(3)
 rows=[];active=False
 for l in lines:
  row=l.strip().split()
  if not row or row[0].startswith('#'): continue
  if row[0] in ['x_scale','y_scale','z_scale']:
   ax='xyz'.index(row[0][0]);scale[ax]=abs(b[int(row[1]),ax]-b[int(row[2]),ax])/float(row[3])
  if row[0]=='verts':active=True
  if row[0]=='delete_verts':break
  if active and row[0][0].isdigit():
   if len(row)==1:row=row*3+[1,0,0,0,0,0]
   if len(row)==9:rows.append(row)
 a=np.array(rows,dtype=float)
 pt=(vals[a[:,:3].astype(int)]*a[:,3:6,None]).sum(1)
 pt[:,:3]+=a[:,6:9]*scale
 return pt
def write(who):
 fem=who=='mara'
 center=np.array([0,6.622,.467]) if fem else np.array([0,8.045,.487])
 scale=np.array([.104,.1,.1])
 b=make(fem)
 coords=(b-center)*scale
 packed={}
 def export(label,raw,fs,tex,morphs=[],ref=False):
  # Rigid positions in hundredths of mm. Keep animated frames as relative offsets.
  p=raw.copy();p[:,:3]-=center;p=p*np.tile(scale,p.shape[1]//3)
  if label=='brows':
   p[:,2]+=.00085
   p[:,1]+=.0022
   p[:,1]+=((np.abs(p[:,0])-.031)*.008)
   p[:,2]+=.0006
  if label=='teeth':
   p[:,1]-=np.where(p[:,4]<-.001,.0065,.0081)
   p[:,2]+=.001
  if label=='skin':
   p[:,:3]-=p[:,3:6]*.043
   # Blend the neck stump to a clean horizontal ring below the collar.
   p[:,1]=np.maximum(-.112,p[:,1])
   neck=np.clip((-p[:,1]-.083)/.027,0,1)
   p[:,0]*=1-neck*.089
   p[:,2]+=neck*.003

  if label=='hair' and fem:
   # Tuck Mara's hair behind the headset.
   w=np.clip((.078-p[:,1])/.056,0,1)*np.clip((np.abs(p[:,0])-.029)/.028,0,1)
   X,Y,Z=p[:,:3].T.copy()
   p[:,0]*=1-.15*w
   p[:,2]-=w*.015
   az=np.arctan2(X/.084,Z/.112)
   left=np.clip((.034-X)/.014,0,1)*np.clip((Z-.005)/.03,0,1)
   R=np.hypot(X/.084,Z/.112)
   tuck=np.clip((.095-Y)/.051,0,1)
   damp=tuck*tuck*(3-2*tuck)
   new=az*(1-.64*damp)-1.035*damp
   C=left*damp
   p[:,0]=p[:,0]*(1-left)+left*np.sin(new)*.084*np.minimum(R,1.08)
   p[:,2]=p[:,2]*(1-left)+left*np.cos(new)*.112*np.minimum(R,1.08)
   p[:,1]+=.010*np.clip((Y-.041)/.07,0,1)
   front=np.clip((p[:,2]-.074)/.02,0,1)*np.clip((.04-np.abs(p[:,0]))/.02,0,1)
   p[:,1]+=front*.013*np.clip((.116-p[:,1])/.042,0,1)
   p[:,2]-=.009*front
  qi,ti=fs[:,:,0],fs[:,:,1]
  keys=[0]+[list(motions).index(k)+1 for k in morphs]
  p=p.reshape(len(p),-1,3)[:,keys].reshape(len(p),-1)
  if ref: p,qi,tex,ti=refine(p,qi,tex,ti)
  pairs,idx=np.unique(np.stack([qi.flatten(),ti.flatten()]).T,axis=0,return_inverse=True)
  a=p[pairs[:,0]].reshape(len(pairs),-1,3)
  tri=idx.reshape(-1,4)[:,[0,1,2,0,2,3]]
  uvmap=tex[pairs[:,1]]
  if label=='skin':uvmap=remap(uvmap)
  print(label,len(pairs),a[:,0].min(0).round(4),a[:,0].max(0).round(4))
  mesh={'pos':np.rint(a[:,0]*1e5).astype(int).flatten().tolist(),'uv':np.rint(uvmap*65535).astype(int).flatten().tolist(),'idx':tri.flatten().tolist()}
  for j,key in enumerate(morphs):mesh[key]=np.rint(a[:,j+1]*1e5).astype(int).flatten().tolist()
  packed[label]=mesh
 vals=np.hstack([b]+list(motions.values()))
 faces=np.array(g['body']);pos=coords[faces[:,:,0]]
 mask=(pos[:,:,1].max(1)>-.114)&(abs(pos[:,:,0]).max(1)<.118)
 export('skin',vals,faces[mask],uv,motions,True)
 for name,path,channels in [('brows','eyebrows/eyebrow002/eyebrow002' if fem else 'eyebrows/eyebrow012/eyebrow012',['browUp','browDown']),('lashes','eyelashes/eyelashes01/eyelashes01',['blink']),('teeth','teeth/teeth_shape01/teeth_shape01',['open']),('hair','hair/bob02/bob02' if fem else 'hair/short01/short01',[]),('eye','high-poly',[])]:
  tex,f=obj(path);pts=attach(path,vals)
  if name=='eye':
   for s in [1,-1]:
    idx=f[:,:,0];q=f[(pts[idx,0]*s).mean(1)>0]; export('eye'+str(s),pts,q,tex)
  else:export(name,pts,f,tex,channels,ref=(name=='brows'))
 return packed
out={k:write(k) for k in ['mara','nico']}
with open('geo.json','w') as f:json.dump(out,f,separators=(',',':'))
json.dump(atlas,open('atlas.json','w'))
