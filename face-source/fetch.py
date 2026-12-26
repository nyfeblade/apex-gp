import os, subprocess, concurrent.futures
prefix='https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/'
paths=['3dobjs/base.obj','eyes/high-poly/high-poly.obj','eyes/high-poly/high-poly.mhclo','eyes/materials/brown_eye.png']
for typ in ('male','female'):
 paths+=['targets/macrodetails/'+k+'-'+typ+'-young.target' for k in ['caucasian','african','asian']]
 paths+=['targets/macrodetails/caucasian-'+typ+'-old.target']
 paths+=['targets/macrodetails/universal-'+typ+'-young-'+m+'muscle-averageweight.target' for m in ['average','max']]
for k in ['eye-left-closure','eye-right-closure','eyebrows-left-down','eyebrows-right-down','eyebrows-left-up','eyebrows-right-up','mouth-corner-puller','mouth-depression','mouth-elevation','mouth-open','mouth-parling','mouth-pursing','mouth-protusion','mouth-retraction','mouth-upward-retraction']:
 paths+=['targets/expression/units/caucasian/'+k+'.target']
def load(path):
 name=os.path.basename(path)
 if not os.path.isfile(name):
  result=subprocess.run(['curl','--retry','2','-fsSL',prefix+path,'-o',name])
  result.check_returncode()
with concurrent.futures.ThreadPoolExecutor(6) as p:list(p.map(load,paths))
