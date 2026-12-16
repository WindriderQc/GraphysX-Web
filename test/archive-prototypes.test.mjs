import assert from 'node:assert/strict';
import {it} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {build} from 'vite';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../'+f,import.meta.url),'utf8')),source=read('public/assets/ports/archive-prototypes-v2.json');
const result=await build({configFile:false,logLevel:'silent',build:{write:false,minify:false,lib:{entry:path.resolve('src/archive-prototypes-scene.ts'),formats:['es'],fileName:'prototype-contract'}}});
const chunk=(Array.isArray(result)?result:[result]).flatMap(r=>r.output).find(o=>o.type==='chunk');
const {buildPrototypeScene,prototypePathLength,restartSplinePhase}=await import('data:text/javascript;base64,'+Buffer.from(chunk.code).toString('base64'));
it('reconstructs the complete evaluated Blender surface deterministically from verified FBX bytes',()=>{
 execFileSync(process.execPath,['scripts/vendor-archive-prototypes.mjs','--check'],{stdio:'pipe'});
 const model=read('public/assets/ports/archive-blender-level1.json'),m=model.meshes[0];assert.equal(m.positions.length,33984*3);assert.equal(m.indices.length,11328*3);assert.equal(m.normals.length,m.positions.length);assert.equal(model.bounds,undefined,'No fit/recenter conversion at runtime');
 assert.equal(model.provenance.sourceSha256,'0aa62ff04fa06988f7dff71b429d980b2766a985f1cf6bb13a160278f38b4e9e');
 for(let axis=0;axis<3;axis++){const values=m.positions.filter((_,i)=>i%3===axis);assert.equal(Math.min(...values),model.sourceBounds.min[axis]);assert.equal(Math.max(...values),model.sourceBounds.max[axis]);}
 assert.ok(model.sourceBounds.min[1]<-6&&model.sourceBounds.max[0]>40);assert.equal(m.materials[0].color[3],1);
 for(let i=0;i<m.normals.length;i+=3)assert.ok(Math.abs(Math.hypot(...m.normals.slice(i,i+3))-1)<1e-5);
 assert.equal(source.level1.authoredVertices,356);assert.equal(source.level1.authoredPolygons,354);assert.equal(source.level1.hostSceneRecovered,false);
 const texture=source.level1.material.slots[0];assert.equal(texture.name,'Tex');assert.equal(texture.typeCode,0);assert.equal(texture.hasImage,false);assert.equal(texture.hasNodeTree,false);
});
it('retains the original camera and point-light axes without using the misoriented FBX camera',()=>{
 assert.deepEqual(source.level1.camera.position,[7.481132,5.343665,6.50764]);assert.deepEqual(source.level1.camera.forward,[-.651558,-.445271,-.61417]);assert.deepEqual(source.level1.lamp.position,[4.076245,5.903862,-1.005454]);assert.equal(source.level1.camera.lens,35);assert.equal(source.level1.camera.near,.1);assert.equal(source.level1.camera.far,100);
});
it('uses the startup Airplane.x binding and the seven BallZ2015 nodes with the measured TV3D path clock',()=>{
 execFileSync(process.execPath,['scripts/vendor-ballz2015-flight.mjs','--check'],{stdio:'pipe'});
 assert.deepEqual(source.spline.sourcePoints,[[40,15,70],[45,-5,60],[60,-5,50],[60,0,40],[40,5,20],[20,10,10],[5,10,0]]);
 assert.deepEqual(source.spline.points,source.spline.sourcePoints.map(([x,y,z])=>[x,y,-z||0]));
 const scene=buildPrototypeScene(source,'spline-flight');assert.doesNotThrow(()=>validateStoredSceneDefinition(scene));
 assert.equal(scene.entities.filter(e=>e.tags?.includes('source-node')).length,7);assert.equal(scene.entities.filter(e=>e.tags?.includes('source-polyline')).length,6);
 const path=scene.entities.find(e=>e.type==='spline');assert.equal(path.path.closed,true);assert.deepEqual(path.path.points,source.spline.points);
 const carrier=scene.entities.find(e=>e.id==='spline-airplane-carrier'),plane=scene.entities.find(e=>e.id==='spline-airplane');assert.equal(plane.parentId,carrier.id);assert.equal(plane.asset.id,'archive-suzanne2-airplane');assert.equal(carrier.behaviors[0].speed,4);assert.equal(carrier.behaviors[0].orientToPath,true);assert.equal(carrier.behaviors[0].lookAheadNodes,.1);
 assert.deepEqual(plane.transform.position,source.spline.planeOffset);assert.deepEqual(plane.transform.rotationDegrees,[0,180,0]);assert.ok(Math.abs(plane.asset.fitSize-5.49649)<.001);
 assert.match(source.spline.activation,/calls AddInteractions after BuildScene/);assert.match(source.spline.planeBinding,/Airplane\.x/);
});
it('keeps the saved StockRoom object types and the TV3D text geometry in the release', async () => {
  execFileSync(process.execPath, ['scripts/vendor-ballz2015-stockroom.mjs', '--check'], { stdio: 'pipe' });
  const assembly = read('src/content/ballz2015-stockroom.json');
  assert.deepEqual(assembly.objects.map(({ name, action, position }) => [name, action, position]), [
    ['Airplane', 'XMESH', [-5, 2, 15]], ['Suzanne1.Magician', 'BILLBOARD', [40, 0, 40]],
  ]);
  assert.deepEqual(assembly.flight.path.points, source.spline.points);
  const geometry = read('public' + assembly.positionText.url);
  const [text] = geometry.meshes;
  assert.equal(geometry.bounds, undefined, 'The mesh must retain its original text baseline');
  assert.equal(text.positions.length / 3, 5426);
  assert.equal(text.indices.length / 3, 4540);
  assert.equal(text.normals.length, text.positions.length);
  assert.deepEqual(text.materials[0].color, [0, 0, 1, 1]);
  const { files } = await productAssetManifest();
  assert.ok(files.includes(assembly.positionText.url));
  assert.ok(files.includes(assembly.flight.asset.url));
});

it('rebases one follower for restart on arbitrary existing clock without resetting the world',()=>{
 const scene=buildPrototypeScene(source,'spline-flight'),path=scene.entities.find(e=>e.type==='spline').path;
 const length=prototypePathLength(path,.1);for(const seconds of [0,1,19.75,10000]){const phase=restartSplinePhase(seconds,4,length);assert.ok(phase>=0&&phase<1);const fraction=(phase+seconds*4/length)%1;assert.ok(Math.min(fraction,1-fraction)<1e-10);}
});
it('publishes both valid ordinary v2 scenes and every model, native FBX and texture byte',async()=>{
 assert.doesNotThrow(()=>validateStoredSceneDefinition(buildPrototypeScene(source,'blender-level1')));const {files}=await productAssetManifest();assert.ok(files.every(f=>!f.endsWith('/')),'Manifest entries are files, never a validation prefix directory');
 for(const a of source.assets){assert.ok(files.includes(a.url),a.url);let b=readFileSync(new URL('../public'+a.url,import.meta.url));if(a.hashEncoding==='git-lf')b=Buffer.from(b.toString().replace(/\r\n/g,'\n'));assert.equal(b.length,a.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);}
 for(const url of ['/assets/ports/archive-prototypes.json','/assets/ports/archive-prototypes-v2.json',...Object.values(source.models).map(m=>m.url)])assert.ok(files.includes(url),url);
});
