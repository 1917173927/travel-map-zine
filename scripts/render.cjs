const fs=require('fs'),sharp=require('sharp'),{VectorTile}=require('@mapbox/vector-tile'),{PbfReader}=require('pbf')

const path=require('path'),{execFileSync}=require('child_process')
const [src,folder,prefix]=process.argv.slice(2)
if(!prefix)throw Error('node render.cjs photo layout-directory output-prefix')
const read=f=>fs.readFileSync(path.join(folder,f),'utf8').replace(/^\uFEFF/,'')
const cfg=JSON.parse(read('layout.json'))
const {canvas:[W,H],anchor:[ax,ay],zoom:z,tileSize:S,ink,fade:[start,end]}=cfg
const project=([lon,lat])=>[(lon+180)/360*2**z,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**(z-1)]
const [mx,my]=project(cfg.center)
const x0=mx-ax/S,y0=my-ay/S
if(!(Number.isInteger(z)&&z>=0&&z<=14&&S>0&&W>0&&H>0&&end>start&&Math.ceil(W/S+1)*Math.ceil(H/S+1)<=32))throw Error('Check layout and tile count')
console.log('Projected points',cfg.points.map(p=>{let [x,y]=project(p);return [(x-x0)*S,(y-y0)*S]}),'meters/unit',40075016.686*Math.cos(cfg.center[1]*Math.PI/180)/(2**z*S))
let map=''
for(let x=Math.floor(x0);x<x0+W/S;x++)for(let y=Math.floor(y0);y<y0+H/S;y++){
 const cache=path.join(folder,'tiles',String(z))
 fs.mkdirSync(cache,{recursive:true})
 const file=path.join(cache,x+'-'+y+'.pbf')
 if(!fs.existsSync(file))fs.writeFileSync(file,execFileSync('curl',['-fsSL','--compressed','--retry','2','--max-time','30','https://tiles.openfreemap.org/planet/latest/'+z+'/'+x+'/'+y+'.pbf'],{maxBuffer:20000000}))
 const layers=new VectorTile(new PbfReader(fs.readFileSync(file))).layers
 let X=(x-x0)*S,Y=(y-y0)*S
 let paths=['','','','','','']
 for(let name of ['water','transportation']){
 let l=layers[name];if(!l)continue
 for(let i=0;i<l.length;i++){
 let f=l.feature(i),p=f.properties,c=p.class
 let k=name=='water'?0:['motorway','trunk','primary','secondary'].includes(c)?3:c=='tertiary'?2:(c=='minor'||(cfg.trails&&c=='path'))?1:c=='rail'&&p.brunnel!='tunnel'?4:-1
 if(k<0||p.brunnel=='tunnel')continue
 if(k&&p.brunnel=='bridge')k=5
 paths[k]+=f.loadGeometry().map(g=>'M'+g.map(a=>(a.x*S/l.extent).toFixed(2)+','+(a.y*S/l.extent).toFixed(2)).join(' ')+(k?'':'Z')).join('')
 }}
 let id='t'+x+y
 map+='<g transform="translate('+X+' '+Y+')"><clipPath id="'+id+'"><rect width="'+S+'" height="'+S+'"/></clipPath><g clip-path="url(#'+id+')">'+paths.map((d,k)=>'<path d="'+d+'" fill="'+(k?'none':cfg.water)+'" fill-opacity=".12" stroke="'+ink+'" stroke-width="'+[1.45,.83,1.03,1.42,1,1.55][k]+'" stroke-opacity="'+[.97,.49,.65,.79,.56,.9][k]+'" '+(k==4?'stroke-dasharray="3 2"':'')+'/>').join('')+'</g></g>'
}

async function main(){
const original=await sharp(src).autoOrient().ensureAlpha().raw().toBuffer({resolveWithObject:true})
const {width,height}=original.info
if(Math.abs(width*H/height-W)>1)throw Error('Canvas ratio must match oriented photo')
const raw={width,height,channels:4}
async function render(s){
 const scale=width*height<5000000?2:1
 return sharp(Buffer.from('<svg width="'+width*scale+'" height="'+height*scale+'" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">'+s+'</svg>')).resize(width,height).ensureAlpha().raw().toBuffer()
}
const a=await render(map),b=await render(read('labels.svg')),mask=await render(read('protect.svg'))
const soft=await sharp(mask,{raw}).extractChannel(3).blur(Math.max(.5,width*.035)).raw().toBuffer()
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
let seed=27
for(let j=0;j<width*height;j++){
 const i=4*j+3,x=(j%width)*W/width,y=Math.floor(j/width)*H/height
 if(mask[i]){a[i]=b[i]=0;continue}
 let v=(cfg.opacity+.105*Math.cos(x/132+y/103)+.045*Math.sin(x/43-y/68))*smooth((end-y-55*Math.cos(x/119))/(end-start))*(1-smooth(soft[j]/128))
 for(const [cx,cy,w,h,r] of cfg.clear)v*=smooth((Math.hypot((x-cx)/w,(y-cy)/h)-1)*Math.min(w,h)/r)
 seed=(Math.imul(seed,1664525)+1013904223)>>>0
 a[i]=Math.round(a[i]*Math.min(1,Math.max(0,v))*(.84+.16*seed/4294967296))
}
let overlay=await sharp(a,{raw}).composite([{input:b,raw}]).png().toBuffer()
let out=await sharp(original.data,{raw}).composite([{input:overlay}]).png().toBuffer()
let orig=await sharp(original.data,{raw}).removeAlpha().raw().toBuffer(), final=await sharp(out).removeAlpha().raw().toBuffer(),alphaMap=await sharp(overlay).raw().toBuffer(),m=0;for(let i=0;i<orig.length;i++)if(!alphaMap[4*Math.floor(i/3)+3]&&orig[i]!=final[i])m++;if(m)throw Error("Photo pixel mismatch "+m);console.log("Verified transparent regions")
const expected=(await sharp(src).metadata()).autoOrient
for(const image of [out,overlay]){
 const size=await sharp(image).metadata()
 if(size.width!==expected.width||size.height!==expected.height)throw Error('Export must match the oriented source dimensions')
}
console.log('Verified original size',expected.width,expected.height)
await sharp(out).resize(610).toFile(prefix+'-preview.png')
fs.writeFileSync(prefix+'.png',out);fs.writeFileSync(prefix+'-map.png',overlay)
const {writePsdBuffer,readPsd}=require('ag-psd')
let data=d=>({width,height,data:new Uint8ClampedArray(d)})
let psd=writePsdBuffer({width,height,imageData:data(await sharp(out).ensureAlpha().raw().toBuffer()),children:[{name:'Photography',imageData:data(original.data)},{name:'Geography',imageData:data(a)},{name:'Geographic labels and markers',imageData:data(b)}]})
fs.writeFileSync(prefix+'.psd',psd)
require('ag-psd').initializeCanvas(()=>{},(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}));console.log(readPsd(psd,{useImageData:true}).children.map(c=>c.name))
}
main()
