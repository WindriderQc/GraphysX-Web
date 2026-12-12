import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {build} from 'vite';
import {parseEmitterStudy} from '../scripts/vendor-emitter-animation.mjs';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';

const source=JSON.parse(readFileSync('server/native-particles-v2.json'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const result=await build({configFile:false,logLevel:'silent',build:{write:false,minify:false,lib:{entry:'test/fixtures/emitter-animation-contract-entry.ts',formats:['es']}}});
const code=(Array.isArray(result)?result:[result]).flatMap(r=>r.output).find(c=>c.type==='chunk').code;
const {AgentWorldParticleSystem:System,GRAPHYSX_AGENT_WORLD_EMITTERS:presets,resolveAgentWorldEmitter:resolve,buildNativeParticles,sampleNativeEmitterAnimation:sample,nativeParticleTravelBounds}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const id='tv3d-emitter-motion-study-0',descriptor=presets.find(p=>p.id===id),e=descriptor.native.emitter;
const config=extra=>resolve({preset:id,...extra}),system=extra=>new System(config(extra));
const positions=s=>s.points.geometry.attributes.position.array.slice(0,s.activeCount*3),colors=s=>s.points.geometry.attributes.aColor.array.slice(0,s.activeCount*3);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);

test('the original published native library remains byte-stable while the extension gets a new URL',()=>{
 for(const file of ['server/native-particles-v1.json','public/assets/ports/native-particles-v1.json'])assert.equal(hash(readFileSync(file,'utf8').replace(/\r\n/g,'\n')),'9b79a44f1ad1fe8963c3155ad45c9f59f8120053983feb216a087d89e796678d');
 assert.equal(source.textureSearch.containers.matchingNames,0);assert.equal(source.textureSearch.incompleteUnityZip.centralDirectoryUnavailable,true);assert.equal(source.readable.find(p=>p.id==='emitter-motion-study').animationInterpretation.nativeParity,false);
});

test('the extra study and original JPEG retain exact bytes; emitter keys never become particle ramps',()=>{
 execFileSync(process.execPath,['scripts/vendor-emitter-animation.mjs','--check'],{stdio:'pipe'});
 const pins=JSON.parse(readFileSync('scripts/fixtures/emitter-animation/sources.json'));assert.equal(pins.files.length,2);
 assert.equal(pins.files[0].sha256,'494ec7387861b9861ac30732e8375cc2c8cef78e8cd23dc60832cfbfaff43249');assert.equal(pins.files[1].sha256,'9bcd44b426864498270a0d71df75497322d77b893605b7d54b9d0dc8d417ac5a');
 for(const p of pins.files){const b=readFileSync('scripts/fixtures/emitter-animation/'+p.fixture);assert.equal(b.length,p.bytes);assert.equal(hash(b),p.sha256);}
 assert.equal(source.sourceFiles.length,57);assert.equal(source.readable.length,34);assert.equal(source.counts.emitters,64);assert.equal(source.textures.length,16);assert.equal(source.counts.originalDdsPixelDecodes,15);
 const xml=readFileSync('scripts/fixtures/emitter-animation/test.TVPJ','utf8'),study=parseEmitterStudy(xml);assert.deepEqual(study,e);assert.deepEqual(study.keyframes,[]);assert.equal(study.emitterKeyframes.length,1);assert.deepEqual(study.emitterKeyframes[0].color,[1,0,0,1]);
 for(const [old,value]of [['key="1"','key="NaN"'],['power="0"','power="-1"'],['speed="0"','speed="-1"'],['lifetime="1"','lifetime="0"'],['color="1,0,0,1"','color="4,0,0,1"']])assert.throws(()=>parseEmitterStudy(xml.replace(old,value)));
 assert.throws(()=>parseEmitterStudy(xml.replace('</emitter-keyframes>',xml.match(/<keyframe[^>]*\/>/)[0]+'</emitter-keyframes>')));assert.throws(()=>parseEmitterStudy('<!DOCTYPE x>'+xml));
});

test('the explicit source-time adapter interpolates all terminal fields and bounds zero-ms generation',()=>{
 const c=config(),a=sample(e,c,0),half=sample(e,c,.5),end=sample(e,c,1),next=sample(e,c,1+1/120);
 const rendered=system();try{assert.equal(descriptor.native.blackKey,true);assert.equal(rendered.points.material.defines.GX_BLACK_KEY,'');}finally{rendered.dispose();}
 assert.deepEqual(a.color,[0,1,0,1]);assert.equal(a.power,100);assert.equal(a.rate,10);assert.deepEqual(half.color,[.5,.5,0,1]);assert.equal(half.power,50);assert.equal(half.generationSpeedMilliseconds,50);assert.equal(half.rate,20);assert.deepEqual(half.direction,[0,0,-.5]);assert.deepEqual(end.color,[1,0,0,1]);assert.equal(end.power,0);assert.equal(end.generationSpeedMilliseconds,0);assert.equal(end.rate,2000);assert.equal(end.phaseSeconds,1);assert.equal(end.cycle,0);near(next.phaseSeconds,1/120);assert.equal(next.cycle,1);
 const changed=sample(e,config({speed:200,rate:20,lifetimeSeconds:2,direction:[1,0,-1]}),.5);assert.equal(changed.power,100);assert.equal(changed.rate,40);assert.equal(changed.lifetimeSeconds,2);assert.deepEqual(changed.direction,[1,0,-.5]);assert.equal(sample(e,config({rate:0}),1).rate,0);
 for(const t of [-1,NaN,Infinity])assert.throws(()=>sample(e,c,t));
});

test('animated emitters are deterministic over coarse/split steps, loop without NaNs and honour disabled emission and seed restart',()=>{
 const a=system({seed:41}),b=system({seed:41});try{a.update(3.5);for(let i=0;i<420;i++)b.update(1/120);assert.deepEqual(positions(a),positions(b));assert.deepEqual(colors(a),colors(b));assert.equal(a.emittedCount,b.emittedCount);assert.ok(a.activeCount<=64);assert.ok(a.emittedCount>64);assert.ok([...positions(a),...colors(a)].every(Number.isFinite));assert.equal(a.animation.phaseSeconds,.5);
  const emitted=a.emittedCount;a.configure(config({seed:41,enabled:false}));a.update(1.1);assert.equal(a.emittedCount,emitted);assert.equal(a.activeCount,0);a.configure(config({seed:42}));assert.equal(a.animation.elapsedSeconds,0);assert.equal(a.activeCount,0);assert.equal(a.emittedCount,0);a.update(.25);assert.ok(a.activeCount>0);
 }finally{a.dispose();b.dispose();}
});

test('animated position and colour affect births; later keys and Studio lifetime edits preserve existing particles',()=>{
 const original=structuredClone(e.emitterKeyframes),key=e.emitterKeyframes[0];Object.assign(key,{location:[10,0,0],generationSpeedMilliseconds:100,lifetimeSeconds:.1});
 const s=system({rate:120,speed:0,gravity:[0,0,0],seed:3});try{s.update(1/120);assert.equal(s.activeCount,1);const first=positions(s)[0],birth=colors(s).slice(0,3);near(first,10/120);s.update(1/120);assert.equal(s.activeCount,2);near(positions(s)[0],first);near(positions(s)[3],20/120);assert.deepEqual(colors(s).slice(0,3),birth);
  s.configure(config({rate:120,speed:0,gravity:[0,0,0],seed:3,lifetimeSeconds:.05}));s.update(.2);assert.ok(s.activeCount>0);near(positions(s)[0],first);assert.deepEqual(colors(s).slice(0,3),birth);assert.ok(s.activeCount<=64);
 }finally{s.dispose();e.emitterKeyframes.splice(0,e.emitterKeyframes.length,...original);}
});

test('framing keeps the future travel of existing births after reducing Speed and Lifetime in Studio',()=>{
 const s=system({seed:19});try{s.update(.5);assert.ok(s.activeCount>0);s.configure(config({seed:19,rate:0,speed:0,lifetimeSeconds:.05}));
  // The first source birth at0.1s keeps its original90-unit/s velocity and1s life.
  assert.ok(s.points.geometry.boundingBox.min.z<=-90,'Existing births must keep their remaining lifetime envelope, not only the new slow defaults');s.update(.4);assert.ok(s.activeCount>0);const bounds=s.points.geometry.boundingBox;for(let i=0;i<s.activeCount;i++)assert.ok(positions(s)[i*3+2]>=bounds.min.z);s.update(.7);assert.equal(s.activeCount,0);
 }finally{s.dispose();}
});

test('position, direction, box/radius, lifetime and power tracks fit the cold lifetime envelope under authored transforms',()=>{
 const old=structuredClone(e.emitterKeyframes),shape=e.shape,descriptorShape=descriptor.shape;e.shape=2;descriptor.shape='box';Object.assign(e.emitterKeyframes[0],{location:[12,-3,8],direction:[1,-1,0],boxSize:[6,4,2],sphereRadius:3,power:170,lifetimeSeconds:1.5});
 const c=config({seed:29,gravity:[0,-3,0],volumeScale:1.4}),bounds=nativeParticleTravelBounds(c),s=new System(c);try{assert.ok(!bounds.isEmpty());for(let i=0;i<480;i++){s.update(1/120);for(let j=0;j<s.activeCount;j++){const p=positions(s).subarray(j*3,j*3+3);for(let axis=0;axis<3;axis++){assert.ok(p[axis]>=bounds.min.getComponent(axis)-1e-4);assert.ok(p[axis]<=bounds.max.getComponent(axis)+1e-4);}}}assert.ok(s.activeCount>0);
 }finally{s.dispose();e.shape=shape;descriptor.shape=descriptorShape;e.emitterKeyframes.splice(0,e.emitterKeyframes.length,...old);}
});

function rgba(bytes){const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20),parts=[];assert.equal(bytes[24],8);assert.equal(bytes[25],6);for(let at=8;at<bytes.length;){const n=bytes.readUInt32BE(at);if(bytes.toString('ascii',at+4,at+8)==='IDAT')parts.push(bytes.subarray(at+8,at+8+n));at+=n+12;}const raw=inflateSync(Buffer.concat(parts)),stride=width*4,pixels=Buffer.alloc(stride*height),paeth=(a,b,c)=>{const p=a+b-c,aa=Math.abs(p-a),bb=Math.abs(p-b),cc=Math.abs(p-c);return aa<=bb&&aa<=cc?a:bb<=cc?b:c;};assert.equal(raw.length,(stride+1)*height);for(let y=0;y<height;y++){const filter=raw[y*(stride+1)];assert.ok(filter<=4);for(let x=0;x<stride;x++){const at=y*stride+x,a=x>=4?pixels[at-4]:0,b=y?pixels[at-stride]:0,c=y&&x>=4?pixels[at-stride-4]:0;pixels[at]=(raw[y*(stride+1)+1+x]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;}}return{pixels,width,height};}

test('the JPEG, two SDK DDS decodes and three reconstructions ship with independent pixel hashes',async()=>{
 const {files}=await productAssetManifest();
 for(const version of [1,2,3])assert.ok(files.includes(`/assets/ports/native-particles-v${version}.json`));
 const previous=readFileSync('public/assets/ports/native-particles-v2.json','utf8').replace(/\r\n/g,'\n');
 assert.equal(hash(previous),'4a56725d733a15b79b77f3026996cf9fc18786b439dc29ad0d43a35c3a982125');
 assert.equal(source.previousSourceUrl,'/assets/ports/native-particles-v2.json');
 assert.equal(JSON.parse(previous).previousSourceUrl,'/assets/ports/native-particles-v1.json');
 assert.deepEqual(JSON.parse(readFileSync('public/assets/ports/native-particles-v3.json')),source);assert.equal(source.reconstructedTextures.length,3);
 const actual=source.textures.find(t=>t.name==='auto2.jpg');assert.equal(actual.sourceFormat,'JPEG');
 const sdk=source.textures.filter(t=>t.sdkMember);
 assert.deepEqual(sdk.map(t=>t.name),['clumpy_blurry.dds','flash3.dds']);
 for(const t of sdk){
  const pin=source.sdkTextureSource.files.find(p=>p.member===t.sdkMember);
  const dds=readFileSync('scripts/fixtures/emitter-animation/'+pin.fixture);
  assert.equal(dds.toString('ascii',0,4),'DDS ');
  assert.equal(dds.length,t.bytes);
  assert.equal(hash(dds),pin.sha256);
  assert.equal(t.sha256,pin.sha256);
 }
 for(const t of [actual,...sdk,...source.reconstructedTextures]){const b=readFileSync('public'+t.url),d=rgba(b);assert.equal(hash(b),t.pngSha256);assert.equal(hash(d.pixels),t.rgbaSha256);assert.equal(d.width,t.width);assert.equal(d.height,t.height);assert.ok(files.includes(t.url));}
 for(const t of source.reconstructedTextures){assert.equal(t.originalSha256,null);assert.equal(t.classification,'present-day-procedural-reconstruction-not-recovered-source');const p=rgba(readFileSync('public'+t.url)).pixels,alphas=[...p].filter((_,i)=>i%4===3);assert.ok(Math.min(...alphas)===0&&Math.max(...alphas)>180);assert.ok(new Set(alphas).size>30);}
});

test('SDK source presets, the remaining diagnostic and all saved reconstruction IDs coexist',()=>{
 const originals=presets.filter(p=>p.native?.textureKind==='missing'),alternatives=presets.filter(p=>p.native?.textureKind==='reconstructed');assert.equal(originals.length,1);assert.equal(alternatives.length,4);assert.equal(presets.length,76);
 assert.equal(originals[0].native.emitter.textureFile,'e1impact.dds');
 assert.equal(originals[0].native.textureUrl,null);
 assert.equal(originals[0].sprite,'native:missing');
 for(const alternative of alternatives){
  const original=presets.find(p=>alternative.id===p.id+'-reconstructed-v1');
  assert.ok(original);
  assert.notEqual(alternative.native.textureUrl,original.native.textureUrl);
  assert.equal(alternative.provenance.sourceSha256,original.provenance.sourceSha256);
  assert.ok(alternative.provenance.deviations.some(t=>t.includes('Present-day procedural reconstruction')));
  if(original!==originals[0]){
   assert.equal(original.native.textureKind,'source');
   assert.equal(original.native.textureUrl,source.textures.find(t=>t.name===original.native.emitter.textureFile).url);
   assert.ok(original.provenance.deviations.some(t=>t.includes('Particle Editor SDK sprite')));
  }
 }
 for(const mode of [false,true]){const doc=buildNativeParticles('emitter-motion-study',mode);assert.doesNotThrow(()=>validateStoredSceneDefinition(doc));assert.deepEqual(JSON.parse(JSON.stringify(doc)),doc);assert.equal(doc.entities.filter(e=>e.emitter?.preset.endsWith('-reconstructed-v1')).length,mode?4:0);const forged=structuredClone(doc);forged.entities.find(e=>e.emitter).emitter.preset='tv3d-firetrail_01-0-reconstructed-v1';assert.throws(()=>validateStoredSceneDefinition(forged));}
});
