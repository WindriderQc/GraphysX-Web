import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {build} from 'vite';
import {PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three';
import {decodeNativeTVP} from '../scripts/decode-native-tvp.mjs';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';

const fixture=name=>readFileSync(new URL('../scripts/fixtures/native-particles/'+name,import.meta.url));
const source=JSON.parse(readFileSync(new URL('../server/native-particles-v1.json',import.meta.url)));
const current=JSON.parse(readFileSync(new URL('../server/native-particles-v2.json',import.meta.url)));
const digest=b=>createHash('sha256').update(b).digest('hex');
const result=await build({configFile:false,logLevel:'silent',build:{write:false,minify:false,lib:{entry:'test/fixtures/native-particle-contract-entry.ts',formats:['es']}}});
const chunk=(Array.isArray(result)?result:[result]).flatMap(r=>r.output).find(c=>c.type==='chunk');
const {AgentWorldParticleSystem,GRAPHYSX_AGENT_WORLD_EMITTERS:presets,resolveAgentWorldEmitter:resolve,buildNativeParticles,selectNativeParticleCommands,nativeParticleTravelBounds}=await import('data:text/javascript;base64,'+Buffer.from(chunk.code).toString('base64'));
const config=(id,extra={})=>resolve({preset:id,...extra}),system=(id,extra={})=>new AgentWorldParticleSystem(config(id,extra));
const native=presets.filter(p=>p.native),points=s=>s.points.geometry.attributes.position.array.slice(0,s.activeCount*3);

test('53 source pins, 19 compiled files and both published manifests reproduce without archive/Python dependencies',()=>{
 execFileSync(process.execPath,['scripts/vendor-native-particles.mjs','--check'],{stdio:'pipe'});
 assert.equal(source.sourceFiles.length,53);assert.equal(source.readable.length,33);assert.equal(source.counts.xmlReadable,16);assert.equal(source.counts.compiledVariants,17);assert.equal(source.counts.emitters,63);assert.equal(source.counts.opaque,0);
 assert.equal(source.sourceFiles.filter(p=>/\.tvp$/i.test(p.fixture)).length,19);
 for(const p of source.sourceFiles){const b=fixture(p.fixture);assert.equal(b.length,p.bytes);assert.equal(digest(b),p.sha256);}
 assert.deepEqual(JSON.parse(readFileSync('public/assets/ports/native-particles-v1.json')),source);
});

test('compiled TVP variants remain distinct from XML; aliases share complete bytes and unknown attractor fields remain raw',()=>{
 for(const p of source.sourceFiles.filter(p=>/\.tvp$/i.test(p.fixture))){const d=decodeNativeTVP(fixture(p.fixture)),variant=source.readable.find(v=>v.availability==='decoded-compiled'&&v.source.sha256===p.sha256);assert.deepEqual(d.emitters,variant.emitters);assert.deepEqual(d.attractors,variant.unresolvedAttractors);}
 assert.equal(source.formerlyOpaque.length,3);assert.equal(source.compiledAliases.length,2);
 const xml=source.readable.find(p=>p.id==='shot2'),compiled=source.readable.find(p=>p.id==='compiled-shot2');assert.equal(xml.emitters[0].generationSpeedMilliseconds,200);assert.equal(compiled.emitters[0].generationSpeedMilliseconds,20);assert.notEqual(xml.emitters[0].textureFile,compiled.emitters[0].textureFile);
 const attractor=source.readable.find(p=>p.id==='compiled-explosion2');assert.equal(attractor.attractors.length,0);assert.equal(attractor.unresolvedAttractors.length,1);assert.equal(attractor.unresolvedAttractors[0].hex.length,272);
 const constant=source.readable.find(p=>p.id==='compiled-lightningball_01');assert.ok(constant.emitters.some(e=>!e.keyframes.length));
});

test('bounded decoder rejects truncation, unknown chunks/revisions, bad sizes, nonfinite fields and invalid string references',()=>{
 const original=fixture('explosion_01.TVP');for(const length of [0,23,319,original.length-1])assert.throws(()=>decodeNativeTVP(original.subarray(0,length)));
 const changed=edit=>{const b=Buffer.from(original);edit(b);assert.throws(()=>decodeNativeTVP(b));};
 changed(b=>b.writeUInt32LE(0,0));changed(b=>b.write('NOPE',28));changed(b=>b.writeUInt32LE(265,32));
 const emitter=original.indexOf(Buffer.from('TVPE')),texture=original.indexOf(Buffer.from('TVT2')),end=original.indexOf(Buffer.from('PEND'));
 changed(b=>b.writeFloatLE(NaN,emitter+8+136));changed(b=>b.writeUInt32LE(0xffffffff,texture+8+8));changed(b=>b.writeUInt32LE(13,end+8+8));changed(b=>b.writeUInt32LE(0x7fffffff,end+8+12));
});

// Independent RGBA PNG defiltering checks the actual shipped pixels, not only file hashes.
function pngRGBA(bytes){
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20),parts=[];assert.equal(bytes[24],8);assert.equal(bytes[25],6);assert.equal(bytes[28],0);
 for(let at=8;at<bytes.length;){const size=bytes.readUInt32BE(at),type=bytes.toString('ascii',at+4,at+8);if(type==='IDAT')parts.push(bytes.subarray(at+8,at+8+size));at+=size+12;}
 const raw=inflateSync(Buffer.concat(parts)),stride=width*4,pixels=Buffer.alloc(stride*height);assert.equal(raw.length,(stride+1)*height);
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<height;y++){const filter=raw[y*(stride+1)];assert.ok(filter<=4);for(let x=0;x<stride;x++){const at=y*stride+x,a=x>=4?pixels[at-4]:0,b=y?pixels[at-stride]:0,c=y&&x>=4?pixels[at-stride-4]:0;pixels[at]=(raw[y*(stride+1)+1+x]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;}}
 return{width,height,pixels};
}
test('all 13 decoded DDS textures retain their pinned RGBA pixels and ship in the product asset manifest',async()=>{
 const {files}=await productAssetManifest();assert.equal(source.textures.length,13);assert.ok(files.includes('/assets/ports/native-particles-v1.json'));
 for(const t of source.textures){const b=readFileSync('public'+t.url),decoded=pngRGBA(b);assert.equal(digest(b),t.pngSha256);assert.equal(decoded.width,t.width);assert.equal(decoded.height,t.height);assert.equal(digest(decoded.pixels),t.rgbaSha256);assert.ok(files.includes(t.url));}
 assert.deepEqual(native.filter(p=>!p.native.textureUrl).map(p=>p.native.emitter.textureFile),['e1impact.dds']);
});

test('77 exact API presets preserve eight curated defaults, source emitter fields, normalized keys and 600-particle budgets',()=>{
 assert.equal(presets.length,77);assert.equal(native.length,69);assert.deepEqual(presets.slice(0,8).map(p=>p.id),['campfire','fireball','ember-smoke','spark-burst','plasma-trail','energy-orb','firetrail','shockwave']);
 assert.equal(config('campfire',{rate:2000,maxParticles:10,lifetimeSeconds:2}).rate,5);
 for(const p of native){const e=p.native.emitter,c=config(p.id);assert.equal(c.rate,1000/Math.max(1,e.generationSpeedMilliseconds));assert.equal(c.maxParticles,Math.min(600,e.maxParticles));assert.equal(c.lifetimeSeconds,e.lifetimeSeconds);assert.equal(c.speed,e.power);assert.deepEqual(c.direction,[e.direction[0],e.direction[1],-e.direction[2]]);assert.deepEqual(c.gravity,e.gravityEnabled?[e.gravity[0],e.gravity[1],-e.gravity[2]]:[0,0,0]);assert.ok(e.keyframes.every(k=>k.size.every(n=>n===k.size[0])));assert.ok(!e.compiledSupplement||e.compiledSupplement.billboardHeight===e.defaultSize);
  for(let i=0;i<e.keyframes.length;i++){assert.equal(p.keyframes[i].t,e.keyframes[i].timeSeconds/e.lifetimeSeconds);assert.equal(p.keyframes[i].size,e.keyframes[i].size[0]);}
 }
 assert.throws(()=>config('tv3d-forged-0'));
});

test('ordinary v2 scene contains all source groups; exact native preset IDs validate and forged IDs are rejected',()=>{
 const doc=buildNativeParticles();assert.doesNotThrow(()=>validateStoredSceneDefinition(doc));assert.equal(doc.entities.filter(e=>e.type==='emitter').length,64);assert.equal(doc.entities.filter(e=>e.type==='group').length,34);assert.equal(doc.entities.filter(e=>e.type==='group'&&e.visible).length,1);
 for(const p of current.readable){const commands=selectNativeParticleCommands(p.id),copy=structuredClone(doc);for(const c of commands){const e=copy.entities.find(e=>e.id===c.id);for(const [key,value]of Object.entries(c.patch))e[key]=key==='emitter'?{...e.emitter,...value}:value;}assert.doesNotThrow(()=>validateStoredSceneDefinition(copy));assert.equal(copy.entities.filter(e=>e.emitter?.enabled).length,p.emitters.length);}
 const forged=structuredClone(doc);forged.entities.find(e=>e.emitter).emitter.preset='tv3d-forged-0';assert.throws(()=>validateStoredSceneDefinition(forged));
});

test('native one-shots start empty, finish their finite source emission, and remain fixed-step deterministic',()=>{
 const id='tv3d-explosion_01-0',a=system(id,{seed:34}),b=system(id,{seed:34});assert.equal(a.activeCount,0);assert.ok(!a.points.geometry.boundingBox.isEmpty(),'Cold Studio framing must know the future extent before any particle spawns');
 try{a.update(.5);for(let i=0;i<60;i++)b.update(1/120);assert.equal(a.emittedCount,10);assert.deepEqual(points(a),points(b));a.update(5);assert.equal(a.emittedCount,10);assert.equal(a.activeCount,0);assert.equal(a.completed,true);a.update(5);assert.equal(a.emittedCount,10);}finally{a.dispose();b.dispose();}
});

test('BallZ2015 pickup uses the archived sprite and a single paced emission', async () => {
  const id = 'tv3d-ballz2015-pickup-0';
  const descriptor = native.find(p => p.id === id);
  const { files } = await productAssetManifest();
  assert.equal(descriptor.native.textureKind, 'source');
  assert.ok(files.includes(descriptor.native.textureUrl));
  const sprite = pngRGBA(readFileSync('public' + descriptor.native.textureUrl));
  assert.deepEqual([sprite.width, sprite.height], [108, 108]);
  assert.equal(digest(sprite.pixels), 'b2e5be529f78c55b4b8176885d6b9c856d6cff29b830aea0e25c59e943daee71');
  assert.deepEqual(descriptor.keyframes[0], { t: 0, size: .25, color: [1, 0, 0], alpha: 1 });
  const pickup = system(id, {});
  try {
    assert.equal(pickup.emittedCount, 0);
    pickup.update(.05);
    assert.equal(pickup.emittedCount, 0);
    pickup.update(.45);
    assert.equal(pickup.emittedCount, 5);
    assert.equal(pickup.activeCount, 5);
    pickup.update(3);
    assert.equal(pickup.emittedCount, 16);
    assert.equal(pickup.activeCount, 0);
    assert.equal(pickup.completed, true);
  } finally { pickup.dispose(); }
});

test('native loop, disabled emission, seed reset and native/curated hot switching retain correct pool/buffer ownership',()=>{
 const id='tv3d-compiled-firetrail_01-0',s=system(id,{seed:23});try{s.update(8);assert.ok(s.emittedCount>600);assert.ok(s.activeCount<=600);assert.equal(s.completed,false);s.configure(config(id,{seed:23,enabled:false}));s.update(2);assert.equal(s.activeCount,0);s.configure(config(id,{seed:24}));assert.equal(s.activeCount,0);assert.equal(s.emittedCount,0);s.update(.1);assert.ok(s.activeCount>0);
  const mesh=s.points.children.find(m=>m.isMesh);assert.ok(mesh.visible);assert.equal(mesh.geometry.attributes.position.count,6);assert.equal(mesh.geometry.instanceCount,s.activeCount);assert.equal(s.points.geometry.drawRange.count,0);assert.ok(s.points.geometry.boundingBox&&!s.points.geometry.boundingBox.isEmpty());
  s.configure(config('campfire',{maxParticles:600}));assert.equal(mesh.visible,false);assert.ok(s.activeCount>0);assert.equal(s.points.geometry.drawRange.count,s.activeCount);s.configure(config(id));assert.equal(s.activeCount,0);assert.equal(mesh.visible,true);s.update(.1);assert.equal(mesh.geometry.instanceCount,s.activeCount);
 }finally{s.dispose();}
});

test('large native billboards retain real world scale, source blend/depth/alpha settings and camera-plane picking',()=>{
 const p=native.find(p=>p.keyframes.some(k=>k.size>=16)),s=system(p.id,{speed:0,volumeScale:0,maxParticles:1});try{s.update(.1);const mesh=s.points.children.find(m=>m.isMesh),g=mesh.geometry;assert.ok(g.instanceCount>0);assert.equal(s.points.material.depthWrite,p.native.emitter.depthWrite);assert.equal(s.points.material.uniforms.uAlphaCutoff.value,p.native.emitter.alphaTest?p.native.emitter.alphaReference/255:0);
  s.points.scale.setScalar(.1);s.points.updateMatrixWorld(true);const camera=new PerspectiveCamera(55,1,.01,1000);camera.position.set(0,0,20);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);const ray=new Raycaster();ray.setFromCamera(new Vector2(0,0),camera);const hits=ray.intersectObject(mesh);assert.ok(hits.some(h=>h.object===s.points));assert.equal(g.attributes.position.array[0],-.5);assert.equal(g.attributes.position.array[3],.5);
 }finally{s.dispose();}
});

test('lifetime framing envelopes contain sampled source particles, including gravity, sphere/box volumes and huge smartbombs',()=>{
 for(const p of native){const c=config(p.id,{seed:17+p.native.emitter.id}),s=system(p.id,{seed:c.seed}),bounds=nativeParticleTravelBounds(c);try{
  for(let t=0;t<8;t+=.1){s.update(.1);const g=s.points.geometry,positions=g.attributes.position.array,sizes=g.attributes.aSize.array;for(let i=0;i<s.activeCount;i++){const v=new Vector3().fromArray(positions,i*3),r=sizes[i]/2;for(let axis=0;axis<3;axis++){assert.ok(v.getComponent(axis)-r>=bounds.min.getComponent(axis)-1e-4,p.id+' min');assert.ok(v.getComponent(axis)+r<=bounds.max.getComponent(axis)+1e-4,p.id+' max');}}}
 }finally{s.dispose();}}
});
