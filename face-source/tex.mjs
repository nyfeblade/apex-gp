import sharp from 'sharp';import {readFileSync as read,writeFileSync as write} from 'node:fs';import {deflateRawSync} from 'node:zlib'
const atlas=JSON.parse(read('atlas.json'))
const geo=JSON.parse(read('geo.json'))
const maps={}
for(const [who,path] of [['mara','skins/young_caucasian_female2/young_lightskinned_female_diffuse2.png'],['nico','skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png']]){
 const pieces=[]
 for(const [left,top,width,height,x,y] of atlas)pieces.push({input:await sharp(path).extract({left,top,width,height}).png().toBuffer(),left:x,top:y})
 const a=await sharp({create:{width:1274,height:1420,channels:3,background:'#774439'}}).composite(pieces).webp({quality:92}).toBuffer()
 write('skin-'+who+'.webp',a)
 maps[who+'skin']=a.toString('base64')
 const {data,info}=await sharp(a).raw().toBuffer({resolveWithObject:true})
 const {pos,uv}=geo[who].skin
 let sums=[0,0,0],n=0
 for(let i=0;i<pos.length/3;i++){
   const off=info.channels*(Math.floor((1-uv[i*2+1]/65535)*info.height)*info.width+Math.floor(uv[i*2]/65535*info.width))
   if(pos[i*3+1]<-9700){
     for(let j=0;j<3;j++)sums[j]+=data[off+j];n++
   }
 }
 console.log(who,sums.map(x=>Math.round(x/n).toString(16)).join(''))
}
for(const [key,path,size] of [['eye','brown_eye.png',768],['browsMara','eyebrows/eyebrow002/eyebrow002.png',512],['browsNico','eyebrows/eyebrow012/eyebrow012.png',512],['lashes','eyelashes/eyelashes01/eyelashes01.png',512],['teeth','teeth/teeth_shape01/teeth.png',512],['hairMara','hair/bob02/bob02_diffuse.png',1024],['hairNico','hair/short01/short01_diffuse.png',1024]]){
 const meta=await sharp(path).metadata()
 console.log(key,meta.width,meta.height,meta.channels)
 maps[key]=(await sharp(path).resize(size).webp({quality:89}).toBuffer()).toString('base64')
}
for (const key in maps)console.log(key,Math.round(maps[key].length/1e3))
const file=deflateRawSync(JSON.stringify({maps,...geo}),{level:8});write('face-rig.dat',file);console.log('total',file.length)
