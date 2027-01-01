import assert from 'node:assert/strict';
import {it} from 'node:test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {build} from 'vite';
import {Box3, Vector3} from 'three';
import {importBrowserModule} from './support/import-browser-module.mjs';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const read=file=>JSON.parse(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
const source=read('public/assets/ports/archive-selectors-v3.json'),evidence=read('scripts/fixtures/selectors-sources.json');
const result=await build({configFile:false,logLevel:'silent',build:{write:false,minify:false,lib:{entry:path.resolve('src/archive-selectors-scene.ts'),formats:['es'],fileName:'selector-contract'}}});
const chunk=(Array.isArray(result)?result:[result]).flatMap(r=>r.output).find(o=>o.type==='chunk');
const {buildSelectorScene,selectorGroundHeight,selectorCarPoses,selectorClearCamera}=await import('data:text/javascript;base64,'+Buffer.from(chunk.code).toString('base64'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const tv3d=read('scripts/fixtures/selector-water-tv3d.json').native;

it('pins native files, prior conversions and original image bytes without conflating the LostValley repair',()=>{
 assert.equal(evidence.sourceFiles.length,56);assert.equal(evidence.assets.length,40);assert.equal(new Set(evidence.sourceFiles.map(s=>s.path)).size,56);
 for(const a of evidence.assets){let b=readFileSync(new URL('../public'+a.url,import.meta.url));if(a.hashEncoding==='git-lf')b=Buffer.from(b.toString().replace(/\r\n/g,'\n'));assert.equal(b.length,a.bytes,a.url);assert.equal(hash(b),a.sha256,a.url);
  const original=evidence.sourceFiles.find(s=>s.path===a.source);assert.ok(original,a.url);if(a.fidelity==='native-byte-identical')assert.equal(original.sha256,a.sha256,a.url);
 }
 const lost=evidence.assets.filter(a=>a.url.includes('/sky/lostvalley/'));assert.equal(lost.length,6);
 assert.ok(lost.every(a=>a.fidelity.startsWith('prior-web JPEG')));
 assert.ok(lost.find(a=>a.url.endsWith('/left.jpg')).source.endsWith('lostvalley_north.bmp'));
 assert.ok(lost.find(a=>a.url.endsWith('/front.jpg')).source.endsWith('lostvalley_west.bmp'));
});
it('retains five source identities and real 50-unit six-face cubes, with no procedural replacement panoramas',()=>{
 assert.deepEqual(source.skies.map(s=>s.name),['ClearBlue','SkyX','ClearNight','LostValley','Winter']);
 for(const s of source.skies){
  const icon=read('public'+s.icon.url),mesh=icon.meshes[0];assert.equal(mesh.positions.length/3,24);assert.equal(mesh.indices.length/3,12);
  assert.equal(mesh.groups.length,6);assert.deepEqual(mesh.materials.map(m=>m.textureUrl),s.faces);
  for(let axis=0;axis<3;axis++){const values=mesh.positions.filter((_,i)=>i%3===axis);assert.equal(Math.min(...values),-25);assert.equal(Math.max(...values),25);}
  assert.ok(mesh.uvs.every(v=>v>=0&&v<=1));assert.equal(mesh.groups.reduce((sum,g)=>sum+g.count,0),36);
 }
});
it('replays the measured TV3D camera poses and first icon contact at both render rates',async()=>{
 const {tv3dAroundMesh,chaseSkyIcon}=await importBrowserModule(new URL('../src/tv3d-camera.ts',import.meta.url));
 const {traces}=read('test/fixtures/revival/tv3d-camera.json');
 const {panorama}=source.sky;
 const vector=([x,y,z])=>new Vector3(x,y,-z);
 const center=vector(panorama.aim);
 for (const trace of traces) {
  if (!trace.mode.startsWith('sky-')) continue;
  if (trace.mode==='sky-zoom') {
   const eye=vector(trace.eye), aim=vector(trace.target);
   const bounds=new Box3().setFromCenterAndSize(aim,new Vector3().setScalar(source.sky.iconSize));
   const samples=new Map(trace.samples.map(([frame,...xyz])=>[frame,vector(xyz)]));
   for (const [i,ms] of trace.elapsedMs.entries()) {
    const hit=chaseSkyIcon(eye,aim,bounds,ms/1000);
    assert.equal(hit,i===trace.elapsedMs.length-1);
    if (samples.has(i+1)) assert.ok(eye.distanceTo(samples.get(i+1))<.0001);
   }
  } else {
   assert.deepEqual(trace.target,panorama.aim);
   for (const [frame,angle,...xyz] of trace.poses) {
    const heading=trace.mode==='sky-tour'?frame*panorama.degreesPerSourceFrame:25;
    assert.ok(Math.abs(heading-angle)<.00001);
    const eye=tv3dAroundMesh(center.toArray(),heading,panorama.radius);
    assert.ok(new Vector3(...eye).distanceTo(vector(xyz))<.0001);
   }
  }
 }
});
it('builds the actual source ring and persistent spin as a valid v2 document',()=>{
 const world=buildSelectorScene(source,'sky-selector');assert.doesNotThrow(()=>validateStoredSceneDefinition(world));
 const icons=world.entities.filter(e=>e.tags?.includes('sky-selector-icon'));assert.equal(icons.length,5);
 for(const [i,e]of icons.entries()){assert.ok(Math.abs(Math.hypot(e.transform.position[0],e.transform.position[2])-125)<1e-9);assert.ok(Math.abs(e.transform.position[2]+Math.sin(i*2*Math.PI/5)*125)<1e-9);assert.equal(e.behaviors[0].speedDegrees,-50);}
 assert.equal(world.entities.find(e=>e.id==='selector-camera-aim').visible,false);assert.equal(world.environment.sky,null);
});
it('keeps a single real Impreza with all four wheels, native source media and disclosed water alternatives',()=>{
 const world=buildSelectorScene(source,'car-selector','lostvalley');assert.doesNotThrow(()=>validateStoredSceneDefinition(world));
 assert.equal(world.environment.sky,'lostvalley');assert.equal(source.car.selectionCallback,'empty');
 const parts=world.entities.filter(e=>e.tags?.includes('selector-car-part'));assert.equal(parts.length,5);assert.equal(parts[0].physics.mass,1500);assert.equal(parts[0].steering.vehicle.wheels.length,4);
 assert.equal(new Set(parts.map(e=>e.asset.url)).size,3);
 const water=world.entities.find(e=>e.id==='selector-native-water');
 assert.equal(water.type,'water');
 assert.notEqual(water.visible,false);
 assert.deepEqual(water.transform.position,[0,402,0]);
 assert.equal(water.water.profile,'tv3d-selector');
 assert.equal(water.water.size,4096);
 assert.equal(water.water.rippleScale,16);
 assert.equal(water.water.flowSpeed,.5);
 assert.ok(water.tags.includes('environment-backdrop'));
 assert.equal(world.entities.find(e=>e.id==='selector-modern-water').visible,false);
 const previousManifest=readFileSync(new URL('../public/assets/ports/archive-selectors.json',import.meta.url),'utf8').replace(/\r\n/g,'\n');
 assert.equal(hash(previousManifest),'2499855caf28c728f11a6bec2742537f3817ca47f64032b309d10d5996b14e42','the immutable previous selector manifest retains its original bytes');
 const v2=readFileSync(new URL('../public/assets/ports/archive-selectors-v2.json',import.meta.url),'utf8').replace(/\r\n/g,'\n');
 assert.equal(hash(v2),'e98d9c274286c034c146edd4f22170fd14af65ff87d8c0f967b3e5ab1c94cd61','the published v2 must stay byte-identical');
 assert.deepEqual(source.car.water,{height:2,extent:[-2048,-2048,2048,2048],distortionTexture:'/assets/selectors/car/distortiontexture.dds',repeat:[16,16],amplitude:150,clipOffset:.75,bumpSpeed:[.5,.5]});
 water.water.profile='unknown';
 assert.throws(()=>validateStoredSceneDefinition(world),/water.profile/);
 assert.ok(world.entities.find(e=>e.id==='selector-terrain').tags.includes('environment-backdrop'));
});
it('keeps the exact TV3D height grid and triangle diagonals in a separate Studio scene',()=>{
 const url='/assets/ports/impreza/models/garage-tv3d-terrain.json';
 const {meshes,provenance,sourceBounds}=read('public'+url);
 const grid=readFileSync(new URL('../scripts/fixtures/selector-tv3d-terrain.f32le',import.meta.url));
 assert.equal(provenance.heightGridSha256,hash(grid));
 const {positions,indices,uvs}=meshes[0];
 assert.equal(positions.length/3,10201);
 assert.equal(indices.length/3,20000);
 assert.deepEqual(indices.slice(0,6),[0,1,101,1,102,101]);
 assert.deepEqual(sourceBounds,{min:[-50,10.44444465637207,-25550],max:[25550,255,50]});
 assert.deepEqual(uvs.slice(0,4),[0,0,10,0]);
 const native=structuredClone(source);
 native.car.tv3dHeights=Array.from({length:10201},(_,i)=>{
  const y=grid.readFloatLE(i*4);
  assert.equal(positions[i*3+1],y);
  return y;
 });
 for (const [x,z,y] of [[-50,50,40.6666641],[30,0,41.1744766],[78,-78,41.6666641]]) {
  assert.ok(Math.abs(selectorGroundHeight(native,x,z)-400-y)<3e-5);
 }
 const world=buildSelectorScene(native,'car-selector');
 assert.doesNotThrow(()=>validateStoredSceneDefinition(world));
 assert.equal(world.id,'archive-car-selector-tv3d');
 const land=world.entities.find(e=>e.id==='selector-terrain');
 assert.equal(land.asset.url,url);
 assert.deepEqual(land.physics,{mode:'static',collider:'trimesh'});
 assert.ok(land.tags.includes('environment-backdrop'));
 assert.ok(selectorCarPoses(native,false)['selector-impreza'][1]>442);
 assert.equal(buildSelectorScene(source,'car-selector').entities.find(e=>e.id==='selector-terrain').type,'terrain');
});
it('retains source image identity and sampled terrain heights without stretching the pixel range',()=>{
 const t=source.car.terrain,bytes=Buffer.from(t.encodedHeights,'base64');assert.equal(t.width,512);assert.equal(t.height,512);assert.equal(t.samples,129);assert.equal(bytes.length,129**2);
 assert.equal(t.imageSha256,hash(readFileSync(new URL('../public/assets/selectors/car/height.jpg',import.meta.url))));
 assert.ok(Math.max(...bytes)>Math.min(...bytes));
 assert.equal(selectorGroundHeight(source,-50,-50),400+bytes[0]/255*22);
 assert.equal(selectorGroundHeight(source,50,50),400+bytes.at(-1)/255*22);
});
it('restores the native drop and handed wheel poses independently of the settled preview',()=>{
 const poses=selectorCarPoses(source,true);assert.deepEqual(poses['selector-impreza'],[30,500.2,0]);
 for(const wheel of source.car.vehicle.wheels)assert.deepEqual(poses['selector-impreza-'+wheel.id],[30+wheel.sourcePosition[0],500.2+wheel.sourcePosition[1],-wheel.sourcePosition[2]]);
 assert.ok(selectorCarPoses(source,false)['selector-impreza'][1]<423);
});
it('keeps an inspection/follow camera above intervening native height samples',()=>{
 const target=[28.69,403.715,10.434],camera=[38,400,-3],clear=selectorClearCamera(source,camera,target);assert.ok(clear[1]>camera[1]);
 for(let i=1;i<=32;i++){const t=i/32,p=target.map((v,j)=>v+(clear[j]-v)*t);assert.ok(p[1]>=selectorGroundHeight(source,p[0],p[2])+.4-1e-9);}
 assert.deepEqual(selectorClearCamera(source,[40,510,-12],[30,500,0]),[40,510,-12]);
});
it('publishes all five model payloads, both raw car images, the original DDS and complete source metadata',async()=>{
 const {files}=await productAssetManifest();for(const s of source.skies)assert.ok(files.includes(s.icon.url),s.icon.url);
 for(const a of evidence.assets)assert.ok(files.includes(a.url),a.url);assert.ok(files.includes('/assets/ports/archive-selectors-v2.json'));
 assert.ok(files.includes('/assets/ports/archive-selectors-v3.json'));
 assert.ok(files.includes(tv3d.conversion.output));
 assert.ok(files.includes('/assets/ports/impreza/models/garage-tv3d-terrain.json'));
});
it('publishes the verbatim nine-level signed V8U8 map generated by the original TV3D DLL',()=>{
 const conversion=tv3d.conversion;
 const input=readFileSync(new URL('../public'+conversion.input,import.meta.url));
 const dds=readFileSync(new URL('../public'+conversion.output,import.meta.url));
 assert.equal(hash(input),conversion.inputSha256);
 assert.equal(hash(dds),conversion.sha256);
 assert.equal(dds.length,conversion.bytes);
 assert.equal(dds.toString('ascii',0,4),'DDS ');
 assert.equal(dds.readUInt32LE(80),0x80000);
 assert.equal(dds.readUInt32LE(88),16);
 assert.equal(dds.readUInt32LE(28),conversion.mipLevels);
 assert.deepEqual([dds.readUInt32LE(16),dds.readUInt32LE(12)],[256,256]);
 assert.ok(dds.readInt8(128)!==dds.readInt8(129),'displacement preserves two independent channels');
});
