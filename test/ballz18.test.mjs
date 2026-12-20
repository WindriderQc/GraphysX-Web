import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Matrix4,Quaternion,Euler,Vector3,Box3} from 'three';
import {importBrowserModule} from './support/import-browser-module.mjs';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url)),json=f=>JSON.parse(read(f)),hash=b=>createHash('sha256').update(b).digest('hex');
const source=json('public/assets/ports/archive-ballz18.json'),native=json('test/fixtures/ballz18/native-blender.json');
const {buildBallz18}=await importBrowserModule(new URL('../src/ballz18-scene.ts',import.meta.url));
const {planBallz18Route,createBallz18Navigator,stepBallz18Navigator,BALLZ18_CHARACTER_START,BALLZ18_CHARACTER_SETTINGS}=await importBrowserModule(new URL('../src/ballz18-character.ts',import.meta.url));
test('the native Blender recovery preserves all eight meshes, local pivots, nonzero split normals and seven exact source targets',()=>{
 assert.equal(native.objects.length,8);assert.equal(native.targets.length,7);assert.equal(hash(read('test/fixtures/ballz18/native-blender.json')),source.source.nativeExportSha256);assert.deepEqual(source.waypoints,native.targets.map(t=>({name:t.name,position:t.position})));
 for(const [i,object]of native.objects.entries()){
  const model=source.models.find(m=>m.id==='level-'+i),payload=json('public'+model.url);assert.equal(payload.bounds,undefined);assert.equal(payload.meshes.length,object.meshes.length);
  const q=new Quaternion().setFromEuler(new Euler(...model.transform.rotationDegrees.map(n=>n*Math.PI/180))),matrix=new Matrix4().compose(new Vector3(...model.transform.position),q,new Vector3(...model.transform.scale)),box=new Box3();
  for(const [j,m]of payload.meshes.entries()){for(const field of ['positions','normals','indices'])assert.equal(hash(Buffer.from(JSON.stringify(m[field]))),hash(Buffer.from(JSON.stringify(object.meshes[j][field]))),object.name+'/'+field+' retains all JSON-canonical source values (signed zero becomes0)');assert.ok(m.normals.some(n=>Math.abs(n)>.1));for(let k=0;k<m.positions.length;k+=3)box.expandByPoint(new Vector3().fromArray(m.positions,k).applyMatrix4(matrix));}
  for(let axis=0;axis<3;axis++){assert.ok(Math.abs(box.min.getComponent(axis)-model.bounds.min[axis])<1e-5);assert.ok(Math.abs(box.max.getComponent(axis)-model.bounds.max[axis])<1e-5);}
 }
});
test('the 2018 FBX cage and original checker/wood/audio bytes remain explicit source resources',()=>{
 const cage=source.models.find(m=>m.id==='cage'),payload=json('public'+cage.url);assert.equal(cage.vertices,19596);assert.equal(cage.triangles,6532);assert.equal(payload.sourceSha256,hash(read('test/fixtures/ballz18/sphere-cage.fbx')));assert.equal(payload.bounds,undefined);
 for(const asset of source.assets)assert.equal(hash(read('public'+asset.url)),asset.sha256);assert.equal(source.assets.length,5);
 assert.ok(source.textures.some(t=>t.file.endsWith('/Damier.png')));assert.ok(payload.meshes[0].positions.every(Number.isFinite));
});
test('the playable scene retains authored starts and discloses the repaired lap gate and three-lap rule',()=>{
 const world=buildBallz18(source);validateStoredSceneDefinition(world);assert.equal(world.entities.filter(e=>e.type==='model').length,11);
 const byId=id=>world.entities.find(e=>e.id===id),player=byId('ballz18-player'),rival=byId('ballz18-rival');assert.equal(player.physics.mass,1);assert.equal(player.geometry.radius,.5);assert.equal(player.steering.driveMode,'torque');assert.equal(player.steering.force,5);assert.equal(rival.steering.angularSpeedCap,15);assert.equal(rival.physics.angularDamping,.05);assert.equal(rival.steering.waypoints.pathId,'ballz18-raceline');
 assert.deepEqual(source.source.player.containerStart,[0,0,0]);assert.deepEqual(source.source.rival.containerStart,[0,0,0]);assert.deepEqual(source.source.player.unityStart,[-3.84,2,0]);assert.deepEqual(source.source.rival.unityStart,[.16,2,2.71]);assert.deepEqual(player.transform.position,source.source.player.unityStart);assert.equal(byId('ballz18-source-markers').visible,false);assert.deepEqual(byId('ballz18-original-finish').transform.position,source.source.finish.position);assert.ok(byId('ballz18-finish').transform.position[0]<0);assert.equal(source.source.finish.position[0],10.35);assert.equal(world.rules.laps,3);assert.ok(source.adaptations.rules.includes('no terminal win'));
 assert.deepEqual(source.source.countdown.map(c=>c.seconds),[.5,1.5,2.5,3.5]);
});
test('the product manifest includes every native model, original runtime resource and countdown interaction',async()=>{
 const files=new Set((await productAssetManifest()).files);assert.ok(files.has('/assets/ports/archive-ballz18.json'));for(const asset of [...source.models,...source.assets])assert.ok(files.has(asset.url),asset.url);
 assert.ok(files.has('/assets/ports/ballz18/ethan.glb'));
});
test('the authored Ethan model, clip ranges and baked navigation are preserved',()=>{
 const witness=json('src/content/ballz18-character-model.json'),nav=json('src/content/ballz18-navmesh.json'),glb=read('public'+witness.asset);
 assert.equal(hash(glb),witness.sha256);
 const gltf=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
 assert.equal(gltf.skins.length,2);
 const joints=[...new Set(gltf.skins.flatMap(skin=>skin.joints))].map(i=>gltf.nodes[i]);
 assert.equal(new Set(joints.map(joint=>joint.name)).size,joints.length,'Shared facial skin joints keep unique identities');
 const head=gltf.nodes.find(node=>node.name==='EthanHead');
 assert.ok(Math.hypot(...head.translation)>9,'The original head joint keeps its neck offset');
 assert.deepEqual(gltf.animations.map(a=>a.name),['Idle','Walk']);
 assert.equal(gltf.images.length,3);
 assert.deepEqual(witness.clips.map(c=>[c.firstFrame,Math.round(c.lastFrame*10)/10]),[[445,517],[215.2,244.9]]);
 assert.equal(nav.tiles.length,6);assert.equal(nav.tiles.reduce((sum,t)=>sum+t.polygons.length,0),29);assert.equal(nav.offMeshLinks.length,86);
 const nativeWorld=buildBallz18(source,true);validateStoredSceneDefinition(nativeWorld);
 const actor=nativeWorld.entities.find(e=>e.id==='ballz18-character'),model=nativeWorld.entities.find(e=>e.id==='ballz18-character-model');
 assert.equal(actor.physics.mode,'kinematic');assert.equal(actor.physics.friction,0);assert.equal(model.parentId,actor.id);
 assert.equal(buildBallz18(source).entities.find(e=>e.id===actor.id).physics,undefined);
});
test('the recovered navigation follows the original source targets at the prefab speed and turn limit',()=>{
 const start=new Vector3(...BALLZ18_CHARACTER_START);
 const route=planBallz18Route(start,new Vector3(...source.waypoints[0].position));
 assert.ok(route.length>=2);
 let last=start;
 for(const waypoint of source.waypoints){
   const path=planBallz18Route(last,new Vector3(...waypoint.position));
   assert.ok(path.length>=2,waypoint.name);
   last=path.at(-1);
 }
 const state=createBallz18Navigator(start,0),target=new Vector3(...source.waypoints[0].position);
 for(let i=0;i<600;i++){
   const before=state.feet.clone(),yaw=state.yaw;
   stepBallz18Navigator(state,target,.02);
   assert.ok(state.feet.distanceTo(before)<=.020001);
   assert.ok(Math.abs(state.yaw-yaw)<=BALLZ18_CHARACTER_SETTINGS.angularSpeed*Math.PI/180*.02+1e-8);
 }
 assert.ok(state.feet.distanceTo(start)>2);
 assert.ok(state.feet.distanceTo(route.at(-1))<=BALLZ18_CHARACTER_SETTINGS.stoppingDistance+1e-6);
 assert.ok(state.speed<.01);
 const before=state.feet.clone();stepBallz18Navigator(state,new Vector3(...source.waypoints[1].position),0);assert.ok(state.feet.equals(before));
});
