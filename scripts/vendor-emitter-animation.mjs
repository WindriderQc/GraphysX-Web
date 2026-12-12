import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {generateNativeParticles} from './vendor-native-particles.mjs';

const root=path.resolve(import.meta.dirname,'..'),fixtures=path.join(root,'scripts/fixtures/emitter-animation');
const archive=process.env.GRAPHYSX_ARCHIVE_ROOT??'C:/Users/Yanik/codes/GraphysX';
const hash=b=>createHash('sha256').update(b).digest('hex');
const textureRoot='/assets/particles/native-v2/';
const sdkTextureUrl=name=>textureRoot+name.replace(/\.dds$/i,'.png');
const sdkPins=async()=>JSON.parse(await fs.readFile(path.join(fixtures,'sdk-textures.json')));

function decodeRgbaImage(input, output) {
 return JSON.parse(execFileSync('python',['-c',[
  'from PIL import Image',
  'import json, hashlib, sys',
  'image = Image.open(sys.argv[1]).convert("RGBA")',
  'if len(sys.argv) > 2: image.save(sys.argv[2])',
  'print(json.dumps(dict(width=image.width, height=image.height, rgbaSha256=hashlib.sha256(image.tobytes()).hexdigest())))',
 ].join('\n'),input,...output?[output]:[]],{encoding:'utf8'}));
}

const attrs=text=>Object.fromEntries([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
const finite=(s,label,min=-100000,max=100000)=>{const n=Number(s);assert.ok(s!==undefined&&s!==''&&Number.isFinite(n)&&n>=min&&n<=max,label);return n;};
const vector=(s,label,separator='/',size=3)=>{assert.equal(typeof s,'string',label);const a=s.split(separator).map(v=>finite(v,label));assert.equal(a.length,size,label);return a;};
const bool=s=>{assert.match(s??'',/^(True|False)$/);return s==='True';};

/** Separate emitter tracks from particle tracks; the legacy parser only handled the latter. */
export function parseEmitterStudy(text){
 assert.ok(text.length<1024*1024&&!text.includes('<!'),'Bounded plain TVPJ required');
 const matches=[...text.matchAll(/<emitter\s+([^>]*?)>([\s\S]*?)<\/emitter>/g)];assert.equal(matches.length,1,'The pinned study has one emitter');
 const [,head,body]=matches[0],a=attrs(head);assert.equal(a.type,'billboard');
 const groups=[...body.matchAll(/<emitter-keyframes>([\s\S]*?)<\/emitter-keyframes>/g)];assert.equal(groups.length,1);
 const emitterKeyframes=[...groups[0][1].matchAll(/<keyframe\s+([^>]*?)\/>/g)].map(m=>{
  const k=attrs(m[1]);return{id:finite(k.id,'key id',0,1024),timeSeconds:finite(k.key,'emitter key time',0,60),location:vector(k.location,'key location'),direction:vector(k.direction,'key direction'),power:finite(k.power,'key power',0,1000),lifetimeSeconds:finite(k.lifetime,'key lifetime',.05,60),color:vector(k.color,'key color',',',4),generationSpeedMilliseconds:finite(k.speed,'key generation interval',0,60000),boxSize:vector(k.boxsize,'key box'),sphereRadius:finite(k.sphereradius,'key radius',0,10000)};
 });
 assert.ok(emitterKeyframes.length>0&&emitterKeyframes.length<=1024);assert.equal(new Set(emitterKeyframes.map(k=>k.id)).size,emitterKeyframes.length);
 for(let i=0;i<emitterKeyframes.length;i++){const k=emitterKeyframes[i];assert.ok(Number.isInteger(k.id));assert.ok(k.color.every(v=>v>=0&&v<=1));assert.ok(k.boxSize.every(v=>v>=0));if(i)assert.ok(k.timeSeconds>emitterKeyframes[i-1].timeSeconds,'Strictly ordered emitter keys');}
 assert.ok(emitterKeyframes.at(-1).timeSeconds>0,'A positive animation period is required');
 const particles=[...body.matchAll(/<particle-keyframes>([\s\S]*?)<\/particle-keyframes>/g)];assert.equal(particles.length,0,'This source study has no particle ramps');
 const e={id:finite(a.id,'emitter id',0,1024),type:a.type,maxParticles:finite(a['max-particles'],'capacity',1,600),defaultSize:finite(a.size,'size',0,10000),location:vector(a.location,'location'),direction:vector(a.direction,'direction'),directional:bool(a.directional),randomDirectionFactor:vector(a.randomdirectionfactor,'jitter'),power:finite(a.power,'power',0,1000),lifetimeSeconds:finite(a.lifetime,'lifetime',.05,60),shape:finite(a.shape,'shape',0,4),textureBinding:a.texture,textureFile:path.win32.basename(a.texture),defaultColor:vector(a.color,'color',',',4),generationSpeedMilliseconds:finite(a.speed,'generation interval',0,60000),gravityEnabled:bool(a.usegravity),gravity:vector(a.gravity,'gravity'),particleChange:finite(a.alphachange,'particle change',0,3),blending:finite(a.alphablending,'blend',0,5),alphaTest:bool(a.alphatest),alphaReference:finite(a.alpharef,'alpha cutoff',0,255),depthWrite:bool(a.alphadepthwrite),boxSize:vector(a.boxsize,'box'),sphereRadius:finite(a.sphereradius,'radius',0,10000),looping:bool(a.looping),keyframes:[],emitterKeyframes,emitterAnimationDurationSeconds:emitterKeyframes.at(-1).timeSeconds};
 assert.ok(Number.isInteger(e.id)&&Number.isInteger(e.maxParticles)&&Number.isInteger(e.shape));assert.ok(e.defaultColor.every(v=>v>=0&&v<=1));return e;
}

function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function pngChunk(name,data){const t=Buffer.from(name),b=Buffer.alloc(12+data.length);b.writeUInt32BE(data.length);t.copy(b,4);data.copy(b,8);b.writeUInt32BE(crc32(Buffer.concat([t,data])),8+data.length);return b;}
/** Stored DEFLATE blocks keep the generated PNG bytes independent of zlib versions. */
export function encodeRgbaPng(width,height,pixels){
 assert.equal(pixels.length,width*height*4);const rows=Buffer.alloc((width*4+1)*height);for(let y=0;y<height;y++)pixels.copy(rows,y*(width*4+1)+1,y*width*4,(y+1)*width*4);
 const blocks=[Buffer.from([0x78,0x01])];for(let at=0;at<rows.length;at+=65535){const n=Math.min(65535,rows.length-at),h=Buffer.alloc(5);h[0]=at+n===rows.length?1:0;h.writeUInt16LE(n,1);h.writeUInt16LE((~n)&65535,3);blocks.push(h,rows.subarray(at,at+n));}
 let a=1,b=0;for(const n of rows){a=(a+n)%65521;b=(b+a)%65521;}const tail=Buffer.alloc(4);tail.writeUInt32BE(((b<<16)|a)>>>0);blocks.push(tail);
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),pngChunk('IDAT',Buffer.concat(blocks)),pngChunk('IEND',Buffer.alloc(0))]);
}

export const RECONSTRUCTION_SPECS=[
 {id:'clumpy-soft-cloud-v1',sourceTextureFile:'clumpy_blurry.dds',label:'Nuage doux · reconstruction',kind:'soft-cloud'},
 {id:'flash-three-rays-v1',sourceTextureFile:'flash3.dds',label:'Éclair rayonnant · reconstruction',kind:'radial-flash'},
 {id:'impact-ring-v1',sourceTextureFile:'e1impact.dds',label:'Anneau d’impact · reconstruction',kind:'impact-ring'}
];
export function reconstructedPixels(kind,size=128){
 assert.ok(RECONSTRUCTION_SPECS.some(s=>s.kind===kind));const pixels=Buffer.alloc(size*size*4),clamp=v=>Math.max(0,Math.min(1,v));
 const lumps=[[-.22,-.18,.34],[.17,-.29,.29],[.3,.11,.3],[-.16,.25,.33],[.01,.02,.42],[-.37,.02,.2],[.12,.37,.19]];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(2*x+1)/size-1,v=(2*y+1)/size-1,r=Math.hypot(u,v);let alpha,red=1,green=1,blue=1;
  if(kind==='soft-cloud'){let cloud=0;for(const [cx,cy,radius]of lumps){const q=((u-cx)**2+(v-cy)**2)/(radius*radius);cloud+=1/(1+q)**3;}alpha=clamp(cloud*.48)*clamp((.94-r)*5);red=.75;green=.8;blue=.86;}
  else if(kind==='radial-flash'){const core=1/(1+(u*u+v*v)*75)**2,h=clamp(1-Math.abs(v)*25)**2*clamp(1-Math.abs(u))**3,w=clamp(1-Math.abs(u)*25)**2*clamp(1-Math.abs(v))**3,d=clamp(1-Math.abs(u-v)*30)**2*clamp(1-r)**4,e=clamp(1-Math.abs(u+v)*30)**2*clamp(1-r)**4;alpha=clamp(core*1.4+h+w+.55*(d+e));green=.66+.34*core;blue=.28+.72*core;}
  else{const q=(r-.49)/.045,ring=1/(1+q*q)**2,inner=.16/(1+(r/.21)**4),edge=clamp((.9-r)*8);alpha=clamp((ring+inner)*edge);green=.7;blue=.33;}
  const i=(y*size+x)*4;pixels[i]=Math.round(red*255);pixels[i+1]=Math.round(green*255);pixels[i+2]=Math.round(blue*255);pixels[i+3]=Math.round(alpha*255);
 }return pixels;
}

export async function generateEmitterLibrary({audit=false}={}){
 const base=await generateNativeParticles({audit}),pins=JSON.parse(await fs.readFile(path.join(fixtures,'sources.json'))),rendered=JSON.parse(await fs.readFile(path.join(fixtures,'rendered.json')));
 for(const p of pins.files){const b=await fs.readFile(path.join(fixtures,p.fixture));assert.equal(b.length,p.bytes);assert.equal(hash(b),p.sha256);if(audit)assert.equal(hash(await fs.readFile(path.join(archive,p.path))),p.sha256);}
 const pin=pins.files.find(p=>p.fixture==='test.TVPJ'),emitter=parseEmitterStudy(await fs.readFile(path.join(fixtures,pin.fixture),'utf8'));
 const image=pins.files.find(p=>p.fixture==='auto2.jpg'),png=await fs.readFile(path.join(root,'public/assets/particles/native-v2/auto2.png'));assert.equal(hash(png),rendered.pngSha256);assert.equal(png.length,rendered.pngBytes);
 if(audit)assert.deepEqual(decodeRgbaImage(path.join(fixtures,'auto2.jpg')),
  {width:rendered.width,height:rendered.height,rgbaSha256:rendered.rgbaSha256});
 const sdk=await sdkPins(),sdkRendered=JSON.parse(await fs.readFile(path.join(fixtures,'sdk-rendered.json')));
 const sdkTextures=[];
 for(const pin of sdk.files){
  const input=path.join(fixtures,pin.fixture),dds=await fs.readFile(input);
  assert.equal(dds.length,pin.bytes,pin.fixture);
  assert.equal(hash(dds),pin.sha256,pin.fixture);
  const url=sdkTextureUrl(pin.fixture),png=await fs.readFile(path.join(root,'public',url));
  const dimensions=sdkRendered[pin.fixture];
  assert.equal(png.length,dimensions.pngBytes,url);
  assert.equal(hash(png),dimensions.pngSha256,url);
  if(audit)assert.deepEqual(decodeRgbaImage(input),{
   width:dimensions.width,height:dimensions.height,rgbaSha256:dimensions.rgbaSha256,
  });
  sdkTextures.push({name:pin.fixture,url,bytes:pin.bytes,sha256:pin.sha256,sourceFormat:'DDS',
   sdkMember:pin.member,...dimensions});
 }
 const reconstructedTextures=[];for(const spec of RECONSTRUCTION_SPECS){const pixels=reconstructedPixels(spec.kind),bytes=encodeRgbaPng(128,128,pixels),url='/assets/particles/native-v2/'+spec.id+'.png';assert.deepEqual(await fs.readFile(path.join(root,'public',url)),bytes);reconstructedTextures.push({...spec,url,width:128,height:128,pngBytes:bytes.length,pngSha256:hash(bytes),rgbaSha256:hash(pixels),classification:'present-day-procedural-reconstruction-not-recovered-source',originalSha256:null,algorithm:'scripts/vendor-emitter-animation.mjs#reconstructedPixels'});}
 const readable=base.readable.map(p=>({...p,emitters:p.emitters.map(e=>({...e,emitterKeyframes:[],emitterAnimationDurationSeconds:0}))}));
 readable.push({id:'emitter-motion-study',label:'TVPJ · étude d’animation de l’émetteur',availability:'emitter-keyframes-source',source:{...pin,fixtureDirectory:'scripts/fixtures/emitter-animation'},compiled:null,emitters:[emitter],attractors:[],animationInterpretation:{keyUsageMask:255,timeUnit:'seconds-current-adapter',implicitFirstKey:'Source default emitter fields at time zero',loop:'Source looping flag repeats over the last emitter key, with the terminal key sampled at exact period boundaries',zeroInterval:'Current adapter caps zero-ms generation at 2000 particles/second and the bounded pool (64 by default in the source)',jpegCoverageAdapter:'The original opaque JPEG stays pixel-exact; current COLOR-mode rendering derives black-background coverage from maximum RGB.',nativeParity:false}});
 const sdkSources=sdk.files.map(p=>({...p,path:sdk.container.path+'::'+p.member}));
 const sources=[...base.sourceFiles,...[...pins.files,...sdkSources].map(p=>({...p,fixtureDirectory:'scripts/fixtures/emitter-animation'}))];
 const textureSearch=JSON.parse(await fs.readFile(path.join(fixtures,'texture-search.json')));
 const textures=[...base.textures,{name:'auto2.jpg',url:textureRoot+'auto2.png',bytes:image.bytes,sha256:image.sha256,sourceFormat:'JPEG',...rendered},...sdkTextures];
 return {
  ...base,schema:'graphysx.native-particles/v2',previousSourceUrl:'/assets/ports/native-particles-v1.json',
  sourceFiles:sources,readable,textures,reconstructedTextures,textureSearch,sdkTextureSource:sdk,
  counts:{...base.counts,readable:34,xmlReadable:17,emitters:64,emitterAnimationStudies:1,
   sourceImages:textures.length,originalDdsPixelDecodes:base.textures.length+sdkTextures.length,
   sdkDdsRecovered:sdkTextures.length,reconstructedSprites:reconstructedTextures.length},
  faithful:[...base.faithful,'The additional test.TVPJ and original auto2.jpg remain byte-exact fixtures; emitter keys are separate from particle keys.',
   'Two named DDS sprites from the archived TrueVision3D SDK Particle Editor are preserved byte for byte and decoded to RGBA PNG. Five neighboring DDS match the retained project copies.'],
  adapted:[...base.adapted,'Emitter keys use an explicit initial-state interpolation/looping adapter, per-birth parameters and bounded zero-ms generation; SDK declarations establish fields and interval units, not the unavailable native interpolation internals.',
   'The three procedural textures remain separately named alternatives with their existing saved preset IDs.'],
  remaining:[...base.remaining.filter(line=>!line.startsWith('Missing clumpy_blurry.dds')),
   'e1impact.dds still uses an explicit diagnostic sprite in source mode.',
   'The separate Machina copies of clumpy_blurry.dds and flash3.dds are unlocated. A neighboring ring.dds differs; the restored files are identified as SDK editions.'],
 };
}

if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(import.meta.filename)){
 if(process.argv.includes('--capture')){
  await fs.mkdir(fixtures,{recursive:true});const dir='Yanik C++ BCKUP/Media/textures n else/effects',files=[];
  for(const name of ['test.TVPJ','auto2.jpg']){const b=await fs.readFile(path.join(archive,dir,name));await fs.writeFile(path.join(fixtures,name),b);files.push({fixture:name,path:dir+'/'+name,bytes:b.length,sha256:hash(b)});}await fs.writeFile(path.join(fixtures,'sources.json'),JSON.stringify({files},null,2)+'\n');
 }
 if(process.argv.includes('--decode-source-image')){
  const target=path.join(root,'public/assets/particles/native-v2');await fs.mkdir(target,{recursive:true});const file=path.join(target,'auto2.png');
  const data=decodeRgbaImage(path.join(fixtures,'auto2.jpg'),file);const b=await fs.readFile(file);await fs.writeFile(path.join(fixtures,'rendered.json'),JSON.stringify({...data,pngBytes:b.length,pngSha256:hash(b)},null,2)+'\n');
 }
 if(process.argv.includes('--decode-sdk-textures')){
  const sdk=await sdkPins(),rendered={};
  for(const pin of sdk.files){
   const input=path.join(fixtures,pin.fixture),file=path.join(root,'public',sdkTextureUrl(pin.fixture));
   assert.equal(hash(await fs.readFile(input)),pin.sha256,pin.fixture);
   const data=decodeRgbaImage(input,file),png=await fs.readFile(file);
   rendered[pin.fixture]={...data,pngBytes:png.length,pngSha256:hash(png)};
  }
  await fs.writeFile(path.join(fixtures,'sdk-rendered.json'),JSON.stringify(rendered,null,2)+'\n');
 }
 if(process.argv.includes('--reconstruct'))for(const s of RECONSTRUCTION_SPECS){const file=path.join(root,'public/assets/particles/native-v2',s.id+'.png');await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,encodeRgbaPng(128,128,reconstructedPixels(s.kind)));}
 const data=await generateEmitterLibrary({audit:process.argv.includes('--audit-source')}),text=JSON.stringify(data,null,2)+'\n';for(const name of ['server/native-particles-v2.json','public/assets/ports/native-particles-v2.json']){const file=path.join(root,name);if(process.argv.includes('--check'))assert.equal((await fs.readFile(file,'utf8')).replace(/\r\n/g,'\n'),text);else await fs.writeFile(file,text);}
 console.log(JSON.stringify({passed:true,...data.counts,sourcePins:data.sourceFiles.length}));
}
