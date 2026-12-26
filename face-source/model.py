import numpy as np
import os,json,zlib
from collections import defaultdict
base,uv,g=[],[],defaultdict(list)
for line in open("base.obj"):
 t=line.split()
 if t:
  if t[0]=='v':base.append(list(map(float,t[1:])))
  if t[0]=='vt':uv.append(list(map(float,t[1:])))
  if t[0]=='g':group=t[1]
  if t[0]=='f':g[group].append([[int(x)-1 for x in typ.split('/')] for typ in t[1:]])
base=np.array(base);uv=np.array(uv)
def target(name):
 t=np.zeros_like(base)
 for line in open(name+'.target'):
  if line[0] in '0123456789':
   vals=line.split()
   t[int(vals[0])]=list(map(float,vals[1:]))
 return t
def make(fem):
 sex='female' if fem else 'male'
 age=.165 if fem else .052
 bias=.115 if fem else .168
 b=base+(1-bias-age-.066)*target('caucasian-'+sex+'-young')+age*target('caucasian-'+sex+'-old')+bias*target('african-'+sex+'-young')+.066*target('asian-'+sex+'-young')+(.11 if fem else .61)*target('universal-'+sex+'-young-maxmuscle-averageweight')
 return b
def ids(k):return np.unique(np.array(g[k])[:,:,0])
if __name__=='__main__':
 for fem in [True,False]:
  b=make(fem)
  for group in ['body','joint-head','joint-jaw','joint-mouth','joint-neck','joint-head-2','joint-l-eye','helper-l-eye','helper-upper-teeth','helper-l-eyelashes-1']:
   x=b[ids(group)]; print(group,len(x),x.mean(axis=0).round(3),x.min(axis=0).round(3),x.max(axis=0).round(3))
  head=b[ids('body')]
  for h in np.arange(head[:,1].max(),head[:,1].max()-2.9,-.1):
   subset=head[np.abs(head[:,1]-h)<.06]
   if len(subset):print(round(h,3),len(subset),subset[subset[:,2].argmax()].round(3),subset[subset[:,0].argmax()].round(3))
