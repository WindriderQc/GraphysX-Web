import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {after} from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { CatmullRomCurve3, Euler, Vector3 } from 'three';
import {build} from 'vite';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
import {
 TICK_SECONDS, compareLapPositions, courseFromScene, createNewtonLapDriver, createFullRapierLapDriver, createRapierLapDriver, runArduinoLap, stepCanContactFrame, summarizeCanContacts,
} from '../scripts/arduino-lap-replay.mjs';
import { checkCoupledWindow, nativeContactFrame, prepareCoupledTrial, prepareCoupledWindow, replayCoupledWindow, summarizeNativeLap, summarizeNativeTrials } from '../scripts/arduino-coupled-replay.mjs';
import { measureResponse, prepareResponse, responseErrors, responses } from '../scripts/arduino-response-replay.mjs';
import { canRotationError, canPlatformContacts, canPlatformErrors, checkCanLanding, checkImpact, checkCanSpin, cokeContacts, impacts, measureImpact, prepareImpact, summarizeCanSpin } from '../scripts/arduino-impact-replay.mjs';
const out=await fs.mkdtemp(path.join(tmpdir(),'graphysx-native-gameplay-contract-'));
await build({configFile:false,publicDir:false,logLevel:'silent',ssr:{noExternal:true},build:{ssr:true,outDir:out,minify:false,rollupOptions:{input:{contract:'test/fixtures/native-gameplay-contract-entry.ts'},output:{format:'es',entryFileNames:'[name].mjs'}}}});
const {buildWorld1TvmAssembly,composeNativeGame,parseLevelAscii,AgentWorldRuntime,createAgentWorldApi,PathRescue,sampleRescuePath,advanceNativeBallThrottle}=await import(pathToFileURL(path.join(out,'contract.mjs')).href);
after(async()=>{const relative=path.relative(path.resolve(tmpdir()),path.resolve(out));assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative)&&path.basename(out).startsWith('graphysx-native-gameplay-contract-'));await fs.rm(out,{recursive:true,force:true});});
const source=JSON.parse(await fs.readFile('public/assets/ports/native-gameplay-v6.json')),unity=JSON.parse(await fs.readFile('public/assets/ports/archive-ballz18.json'));
const fullLaps = JSON.parse(await fs.readFile('scripts/fixtures/arduino-full-laps.json', 'utf8'));
const diagonalLap = JSON.parse(await fs.readFile('scripts/fixtures/arduino-level1-diagonal.json', 'utf8'));
const westLap = JSON.parse(await fs.readFile('scripts/fixtures/arduino-level1-west.json', 'utf8'));
const platformLap = JSON.parse(await fs.readFile('scripts/fixtures/arduino-level3-lap.json', 'utf8'));
const cokeLap = JSON.parse(await fs.readFile('scripts/fixtures/arduino-level3-coke-lap.json', 'utf8'));
const coupled = JSON.parse(await fs.readFile('scripts/fixtures/arduino-coupled-contacts.json', 'utf8'));
const humanContacts = JSON.parse(await fs.readFile('scripts/fixtures/arduino-human-contacts.json', 'utf8'));
const crowdContacts = JSON.parse(await fs.readFile('scripts/fixtures/arduino-crowd-contacts.json', 'utf8'));
const rescueNewtonPath = 'scripts/fixtures/arduino-rescue-newton.json';
const rescueNewton = JSON.parse(await fs.readFile(rescueNewtonPath, 'utf8'));
const rescueTv3d = JSON.parse(await fs.readFile('scripts/fixtures/arduino-rescue-tv3d.json', 'utf8'));
const lapRuntime = { AgentWorldRuntime, createAgentWorldApi, advanceNativeBallThrottle };
const tv3dFlight = JSON.parse(await fs.readFile('scripts/fixtures/suzanne-airplane/tv3d-motion.json', 'utf8'));
function compose(id){const runtime=new AgentWorldRuntime({schema:'graphysx.agent-world/v2',id:'source-contract',label:'Source contract',entities:[]}),base=createAgentWorldApi(runtime),api=new Proxy(base,{get(target,key){if(key==='levels')throw Error('Native selection must not access personal level storage');return target[key];}});try{composeNativeGame(api,source,source.profiles.find(p=>p.id===id),unity);return api.exportDocument();}finally{runtime.dispose();}}
test('Metal03 alternatives preserve the three archive bytes and target only Level 3 Two Way platforms', async () => {
 const file = '/assets/ports/arduino-native/metal03-variants-v1.json';
 const evidence = JSON.parse(await fs.readFile('public'+file));
 const assets = new Set((await productAssetManifest()).files);
 assert.ok(assets.has(file));
 assert.equal(evidence.symbols,'$Mr');
 assert.deepEqual(evidence.normals.map(normal=>normal.variant),['A','B','C']);
 for (const normal of evidence.normals) {
  const bytes = await fs.readFile('public'+normal.url);
  assert.ok(assets.has(normal.url));
  assert.equal(bytes.length,normal.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),normal.sha256);
 }
 const isWall = entity=>entity.tags?.includes('arduino-level3-metal03-wall');
 assert.equal(compose('arduino-level2').entities.some(isWall),false);
 const walls = compose('arduino-level3').entities.filter(isWall);
 assert.equal(walls.length,178);
 assert.ok(walls.every(wall=>wall.material.texture.id==='two-way'&&wall.material.normalTexture==null
  && wall.tags.some(tag=>['symbol:$','symbol:M','symbol:r'].includes(tag))));
});
test('every native composition passes the real persisted-scene validator without personal level storage',()=>{
 for(const p of source.profiles){const d=compose(p.id);assert.equal(d.id,'native-gameplay-'+p.id);assert.equal(d.rules.presentation.sourceId,p.id);assert.equal(d.rules.laps,undefined);assert.equal(d.rules.timer,undefined);assert.doesNotThrow(()=>validateStoredSceneDefinition(d));}
});

test('only the dormant 999 branch binds a 2011 track and the eight v5 profiles remain intact', async () => {
 const previous = JSON.parse(await fs.readFile('public/assets/ports/native-gameplay-v5.json'));
 assert.deepEqual(source.profiles.slice(0,-1), previous.profiles);
 assert.deepEqual(source.sources.slice(0,previous.sources.length), previous.sources);
 assert.equal(source.profiles.at(-1).id, 'ballz-2011-level0');
 const inputs = source.sources.filter(s => s.family === 'ballz2011');
 assert.equal(inputs.length, 27);
 const hash = suffix => inputs.find(s => s.path.endsWith('/'+suffix)).sha256;
 assert.equal(hash('Release/Template.exe'), 'c1f6b587637f1336318cce14547556769a1fe441504f3f352312b9476a7af178');
 assert.equal(hash('Level0.TVM'), hash('SlideLarge.TVM'));
 assert.equal(hash('Level1.TVM'), hash('SlideLong1.TVM'));
 assert.equal(hash('BallZ/Map1.TVM'), hash('Release/Media/Map1.TVM'));
 assert.equal(new Set(['Level0.TVM','Level1.TVM','Map1.TVM'].map(hash)).size,3);
 const {startup,scene,entryCamera,chase,models} = source.ballz2011;
 assert.deepEqual([startup,scene], [777,999]);
 assert.deepEqual(entryCamera, {position:[0,100,-150],target:[0,5,0]});
 assert.deepEqual(chase, {offset:[0,25,-50],targetOffset:[0,0,0],speed:100,fov:45});
 const assets = new Set((await productAssetManifest()).files);
 for (const version of [5,6]) assert.ok(assets.has('/assets/ports/native-gameplay-v'+version+'.json'));
 for (const [key,name,scale] of [['track','Level0.TVM',.5],['station','FinishStation.TVM',.5],['ring','ring.tvm',.25]]) {
  const model = models[key], url = '/assets/ports/'+model.id+'.json';
  assert.ok(assets.has(url));
  const payload = JSON.parse(await fs.readFile('public'+url));
  assert.equal(payload.sourceSha256,hash(name));
  const {min,max,size} = payload.bounds;
  assert.equal(model.fitSize, Math.max(...size)*scale);
  assert.deepEqual(model.position,min.map((v,i) => (v+max[i])*scale/2*(i===2?-1:1) || 0));
  const mesh = payload.meshes[0];
  assert.equal(mesh.positions.length,model.vertexCount*3);
  assert.equal(mesh.indices.length,model.triangleCount*3);
  assert.ok(!mesh.normals || mesh.normals.some(n=>n!==0));
 }
});

test('Level 0 uses physical terrain, translation-only chase and a scoreless manual run', () => {
 const {entities,rules,environment} = compose('ballz-2011-level0');
 assert.equal(rules.completion,'manual');
 for (const key of ['scoring','finish','timer','laps','collectibles']) assert.equal(rules[key],undefined);
 assert.deepEqual(rules.presentation.hud.fields,[]);
 assert.deepEqual(rules.presentation.camera,{mode:'follow',position:[0,25,50],fov:45});
 assert.deepEqual(environment.physics.gravity,[0,-25,0]);
 const shell = entities.find(e=>e.id===rules.subjectId);
 assert.deepEqual(shell.transform.position,[0,50,0]);
 assert.equal(shell.geometry.radius,1);
 assert.equal(shell.physics.mass,1250);
 assert.equal(shell.steering.force,50000);
 assert.equal(shell.steering.jumpImpulse,0);
 const {track,station,ring} = source.ballz2011.models;
 for (const model of [track,station]) {
  const e = entities.find(e=>e.asset?.id===model.id);
  assert.equal(e.asset.fitSize,model.fitSize);
  assert.deepEqual(e.transform.position,model.position);
  assert.equal(e.physics.mode,'static');
  assert.equal(e.physics.collider,'trimesh');
  assert.equal(e.physics.friction,.01);
  assert.equal(e.physics.restitution,.01);
 }
 const rings = entities.filter(e=>e.asset?.id===ring.id);
 assert.equal(rings.length,100);
 for (let i=0;i<100;i++) {
  const marker = rings.find(e => e.id === 'level0-ring-'+i);
  assert.deepEqual(marker.transform.position,[10*i,-397,-10*i || 0]);
  assert.ok(!marker.physics && !marker.behaviors?.length);
 }
});

test('both Suzanne scenes retain the Scene3D actors, native Finish mesh and source soundtrack', async () => {
 execFileSync(process.execPath, ['scripts/vendor-scene3d-assets.mjs', '--check'], { stdio: 'pipe' });
 const manifest = await productAssetManifest();
 for (const asset of ['/assets/ports/scene3d-finish.json', '/assets/audio/scene3d/intro.mp3', '/assets/audio/scene3d/Piano.mp3']) {
  assert.ok(manifest.files.includes(asset), asset);
 }
 for (const profile of ['scene3d-suzanne1', 'scene3d-suzanne2']) {
  const { entities } = compose(profile);
  const byId = id => entities.find(entity => entity.id === id);
  const humans = entities.filter(entity => entity.tags?.includes('scene3d-human'));
  assert.equal(humans.length, 10);
  for (const human of humans) {
   const [x, y, z] = human.transform.position;
   assert.equal(y, 6);
   assert.ok(Math.abs(x) <= 43.2 && Math.abs(z) <= 43.2);
   assert.equal(human.steering.wander.turnEveryTicks, 21);
   assert.equal(human.physics.mass, 1);
   const flame = byId(human.id + '-flame');
   assert.equal(flame.parentId, human.id);
   assert.equal(flame.billboardCycle, 'tv3d-fire');
  }
  assert.equal(entities.filter(entity => entity.tags?.includes('scene3d-planets')).length, 5);
  assert.equal(byId('scene3d-earth').transform.rotationDegrees[2], 23);
  assert.equal(byId('scene3d-earth').material.texture.id, 'scene3d-earth');
  assert.equal(byId('scene3d-clouds').material.texture.id, 'earth-clouds-alpha');
  assert.equal(byId('scene3d-clouds').material.opacity, 1);
  assert.ok(manifest.files.includes('/assets/textures/scene3d/earth-clouds.jpg'));
  assert.ok(manifest.files.includes('/assets/archives/milky-way/earth-clouds.jpg'));
  assert.deepEqual(byId('scene3d-campfire').transform.position, [-36, .24, -36]);
  assert.equal(byId('scene3d-testcone').material.texture.id, 'two-way');
  const boardTexture = byId('scene3d-finish-board').material.texture;
  assert.equal(boardTexture.id, 'classic-checkerboard');
  assert.deepEqual(boardTexture.repeat, [1, 1]);
  assert.equal(byId('scene3d-finish-text').asset.id, 'archive-scene3d-finish');
  assert.equal(byId('scene3d-intro').sound.loop, false);
  assert.equal(byId('scene3d-piano').sound.loop, true);
  assert.equal(byId('scene3d-piano').sound.autoplay, false);
 }
});

test('the two CubX markers in each Suzanne use the full pinned actor and an editable 25-second loop', () => {
 const positions = [
  [[-46.8, 13.2, -46.8], [46.8, 13.2, 46.8]],
  [[-46.8, 13.2, 46.8], [46.8, 13.2, 46.8]],
 ];
 for (const [index, profile] of ['scene3d-suzanne1', 'scene3d-suzanne2'].entries()) {
  const { entities } = compose(profile);
  const actors = entities.filter(entity => entity.tags?.includes('scene3d-cubx-actor')).sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(actors.map(actor => actor.transform.position), positions[index]);
  for (const actor of actors) {
   assert.ok(actor.transform.scale.every(scale => Math.abs(scale - .072) < 1e-9));
   const rig = entities.filter(entity => entity.id.startsWith(actor.id + '-'));
   assert.equal(rig.filter(entity => entity.type === 'group').length, 69);
   const meshes = rig.filter(entity => entity.type === 'mesh');
   assert.equal(meshes.length, 44);
   assert.equal(meshes.reduce((sum, mesh) => sum + mesh.mesh.positions.length / 3, 0), 2968);
   assert.ok(rig.every(entity => !entity.physics));
   const tracks = rig.flatMap(entity => entity.behaviors ?? []);
   assert.equal(tracks.length, 45);
   assert.ok(tracks.every(track => track.type === 'keyframes' && track.loop && track.durationSeconds === 25));
  }
 }
 assert.equal(compose('arduino-level3').entities.some(entity => entity.tags?.includes('scene3d-cubx-actor')), false);
});

test('ArduinoGUI reproduces the pinned grids without Cup boundaries, second crowd or solid posts', async () => {
 const arenas = JSON.parse(await fs.readFile('src/content/arduino-arenas.json'));
 const manifest = await productAssetManifest();
 assert.equal(arenas.revision, source.arduino.revision);
 for (const [index, { sky, rows, screenshot, laps }] of arenas.levels.entries()) {
  const d = compose(`arduino-level${index + 1}`);
  const scale = index === 2 ? 1 : 2.4;
  assert.deepEqual(d.environment.physics.gravity, [0,-9.81*scale,0]);
  const native = ([x,y,z]) => [(x-10)*scale, y*scale, (z-rows.length/2)*scale];
  assert.equal(laps, 3);
  assert.equal(d.rules.laps, undefined);
  assert.equal(d.environment.sky, sky.toLowerCase());
  assert.ok(manifest.files.includes(screenshot.url));
  const bytes = await fs.readFile('public' + screenshot.url);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), screenshot.sha256);
  const floor = d.entities.find(e => ['ballz-floor','archive-level3-floor'].includes(e.id));
  assert.equal(floor.geometry.width, 20*scale);
  assert.equal(floor.geometry.depth, 20*scale);
  assert.equal(floor.physics.restitution, index === 0 ? .39 ** 2 / .4 : .4);
  const ball = d.entities.find(e => e.id === d.rules.subjectId);
  const damping = index === 0 ? 60 * (1 / (1 - .1045 * .02) - 1) : index === 2 ? .123 : .1045;
  assert.equal(ball.physics.linearDamping, damping);
  assert.equal(ball.physics.angularDamping, damping);
  assert.equal(floor.transform.position[2], index === 2 ? .5 : 0);
  assert.ok(!d.entities.some(e => ['terrain','crowd'].includes(e.type) || e.tags?.includes('start')));
  const lamps = d.entities.filter(e => e.type === 'point-light').sort((a,b) => a.id.localeCompare(b.id));
  assert.deepEqual(lamps.map(e => e.transform.position), [native([8,20,8]), native([32,20,32])]);
  assert.ok(lamps.every(e => e.distance === 40*scale && e.decay === 0 && e.intensity === .0052));
  const blocks = d.entities.filter(e => e.tags?.includes(index === 2 ? 'platform' : 'wall'));
  assert.equal(blocks.length, [106,140,178][index]);
  const positions = new Set(blocks.map(e => {
   assert.equal(e.geometry.height, scale);
   assert.equal(e.physics.material, index === 2 ? 'ground' : 'wall');
   const [x, , z] = e.transform.position.map(value => value / scale);
   const startLip = index === 0 && Math.abs(z + 4.5) < 1e-8
    && (Math.abs(x + 5.5) < 1e-8 || Math.abs(x + 4.5) < 1e-8);
   const edgeRadius = startLip ? .00121 : fullLaps.edgeRadiusSourceUnits[index + 1];
   assert.equal(e.physics.boxEdgeRadius, edgeRadius === undefined ? undefined : scale * edgeRadius);
   assert.equal(e.physics.restitution, startLip ? .37 ** 2 / .4 : .4);
   return e.transform.position.map(v => v.toFixed(4)).join();
  }));
  for (const [z,row] of rows.entries()) for (const [x,tile] of [...row].entries()) {
   if ('TZM$r'.includes(tile)) assert.ok(positions.has(native([x+.5,.5,z+.5]).map(v => v.toFixed(4)).join()));
  }
  const posts = d.entities.filter(e => e.tags?.includes('gate-post'));
  assert.ok(posts.every(e => !e.physics && e.geometry.radialSegments === 8));
  assert.deepEqual(new Set(posts.map(e => e.transform.position)), new Set(['H','h','F','f'].map(k => native(source.arduino.levels[index].gates[k]))));
  assert.deepEqual(d.rules.spawn.position, native([5,2,5]));
  assert.deepEqual(d.rules.presentation.camera.position, native([0,10,-10]));
  assert.deepEqual(d.rules.presentation.camera.target, native([10,5,10]));
 }
});

test('ArduinoGUI composes and serializes the source floor, walls and gate colors on all three boards', () => {
 const boards = [
  { floor: 'classic-alien01', normal: 'classic-alien01-normal', wall: 'two-way' },
  { floor: 'classic-checkerboard', wall: 'classic-wood03', wallNormal: 'arduino-wood03-normal' },
  { floor: 'classic-alien02', normal: 'classic-alien02-normal', wall: 'two-way' },
 ];
 for (const [index, board] of boards.entries()) {
  const { entities, rules } = compose(`arduino-level${index + 1}`);
  const ball = entities.find(entity => entity.id === rules.subjectId);
  const nativeScale = ball.geometry.radius / .3;
  assert.equal(ball.steering.driveMode, 'torque');
  assert.ok(Math.abs(ball.steering.force - .5 * nativeScale ** 2) < 1e-12);
  const floor = entities.find(entity => /^ballz-floor$|^archive-level3-floor$/.test(entity.id));
  assert.equal(floor.material.texture.id, board.floor);
  assert.deepEqual(floor.material.texture.repeat, [6, 6]);
  assert.equal(floor.material.normalTexture?.id, board.normal);
  if (board.normal) assert.deepEqual(floor.material.normalTexture.repeat, [6, 6]);
  const walls = entities.filter(entity => entity.tags?.includes(index === 2 ? 'platform' : 'wall'));
  assert.ok(walls.length >= [106, 140, 177][index]);
  for (const wall of walls) {
   assert.equal(wall.material.texture.id, board.wall);
   assert.equal(wall.material.normalTexture?.id, board.wallNormal);
  }
  assert.ok(!entities.some(entity => entity.tags?.includes('platform-top')));
  const towers = entities.filter(entity => entity.tags?.includes('post') || entity.tags?.includes('gate-post'));
  assert.deepEqual(towers.map(tower => tower.material.color).sort(), ['#0000ff', '#0000ff', '#ff0000', '#ff0000']);
  for (const id of [rules.finish.triggerId, rules.checkpoints[0].triggerId]) {
   const gate = entities.find(entity => entity.id === id);
   assert.equal(gate.material.opacity, 0);
   assert.equal(gate.physics.mode, 'trigger');
  }
 }
});

test('ArduinoGUI contacts reproduce the archived Newton probe at both scales', () => {
 execFileSync(process.execPath, ['scripts/probe-suzanne-contacts.mjs', 'scripts/fixtures/arduino-contacts.json'], { stdio: 'pipe' });
});

test('ArduinoGUI leaves the original start seam and completes both full lap routes', async () => {
 for (const level of [1, 2]) {
  const scene = compose(`arduino-level${level}`);
  const course = courseFromScene(scene);
  const falling = createRapierLapDriver(course, lapRuntime);
  let releaseTick = 0;
  try {
   for (let tick = 1; tick <= 120; tick++) {
    const { position } = falling.advance({ heading: 0, held: false });
    if (position[1] < .95) {
     releaseTick = tick;
     assert.ok(position[level === 1 ? 2 : 0] < 5, 'Ball should fall outward from the source ledge');
     break;
    }
   }
  } finally {
   falling.close();
  }
  assert.ok(releaseTick > 0 && Math.abs(releaseTick - fullLaps.seamReleaseTick) <= 12, `Level ${level} seam release tick ${releaseTick}`);
  for (const route of fullLaps.routes) {
   const lap = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, route.waypoints);
   const [start, , finish] = route.newtonGateTicks[level];
   assert.equal(lap.gateTicks.length, 3, `Level ${level}, ${route.id}`);
   assert.ok(Math.abs(lap.seconds - (finish - start) * TICK_SECONDS) < .6, `Level ${level}, ${route.id} duration ${lap.seconds}`);
  }
 }
});

test('ArduinoGUI Level 1 completes the diagonal lap with the original recorded mouse picks', async context => {
 const course = courseFromScene(compose('arduino-level1'));
 assert.deepEqual(course.start, diagonalLap.start);
 assert.equal(TICK_SECONDS, 1 / diagonalLap.tickHz);
 const result = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, diagonalLap.waypoints, diagonalLap.picks);
 const [start, , finish] = diagonalLap.gateTicks;
 assert.equal(result.positions.length, diagonalLap.picks.length);
 assert.equal(result.gateTicks.length, 3, `Diagonal replay gates ${result.gateTicks}`);
 assert.ok(Math.abs(result.seconds - (finish - start) * TICK_SECONDS) < .7, `Diagonal lap took ${result.seconds} seconds`);
 // The old replay struck the corner at (5, 13) on this tick.
 assert.ok(result.positions[2198][0] < 4.7, 'The diagonal must clear the inside corner on the return leg');
 context.diagnostic(JSON.stringify({ diagonal: result.seconds, gates: result.gateTicks, atCorner: result.positions[2198] }));
});

test('ArduinoGUI Level 1 west and diagonal recordings finish after a cold scene reload', async context => {
 const authored = compose('arduino-level1');
 const restored = new AgentWorldRuntime(JSON.parse(JSON.stringify(authored)));
 let reopened;
 try { reopened = restored.exportDocument(); }
 finally { restored.dispose(); }
 assert.equal(westLap.newtonDllSha256, fullLaps.newtonDllSha256);
 assert.equal(westLap.tickHz, 1 / TICK_SECONDS);
 assert.equal(westLap.picks.length, 2750);
 const route = fullLaps.routes.find(({ id }) => id === westLap.routeId);
 assert.deepEqual(westLap.gateTicks, route.newtonGateTicks[1]);
 for (const [label, scene] of [['authored', authored], ['reopened', reopened]]) {
  const course = courseFromScene(scene);
  assert.deepEqual(course.start, westLap.start);
  const west = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, route.waypoints, westLap.picks);
  assert.equal(west.positions.length, westLap.positions.length);
  assert.equal(west.gateTicks.length, 3, label + ' west gates');
  assert.ok(Math.abs(west.seconds - (westLap.gateTicks[2] - westLap.gateTicks[0]) * TICK_SECONDS) < .35);
  const errors = compareLapPositions(westLap, west);
  assert.ok(errors.rms < .5 && errors.peak < 1.3, label + ' west errors ' + JSON.stringify(errors));
  // The previous replay took the corner at (8, 1) instead of the face at x = 8.
  assert.ok(west.positions[1275][2] < 1.05, label + ' west wall approach');
  const diagonal = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, diagonalLap.waypoints, diagonalLap.picks);
  assert.equal(diagonal.gateTicks.length, 3, label + ' diagonal gates');
  assert.ok(Math.abs(diagonal.seconds - (diagonalLap.gateTicks[2] - diagonalLap.gateTicks[0]) * TICK_SECONDS) < .35);
  assert.ok(diagonal.positions[2198][0] < 4.7, label + ' diagonal corner clearance');
  context.diagnostic(JSON.stringify({ label, west: west.seconds, ...errors, diagonal: diagonal.seconds }));
 }
});

test('ArduinoGUI Level 3 crosses finish, half and finish from the platform with the Newton tape', async context => {
 const scene = compose('arduino-level3'), course = courseFromScene(scene);
 assert.equal(scene.entities.some(e => e.physics?.material === 'human'), false);
 assert.deepEqual(course.start, [5, 2, 5]);
 const replay = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, [], platformLap.picks);
 assert.equal(replay.gateTicks.length, 3);
 replay.gateTicks.forEach((tick, i) => assert.ok(Math.abs(tick - platformLap.gateTicks[i]) <= 5));
 for (const [tick, ...point] of platformLap.samples) {
  assert.ok(Math.hypot(...point.map((v,i) => v - replay.positions[tick-1][i])) < .15, 'Platform tick ' + tick);
 }
 context.diagnostic(JSON.stringify({ platform: replay.seconds, gates: replay.gateTicks }));
});

test('Level 3 finishes with all ten falling cans on immediate and delayed starts', async context => {
 const scene = compose('arduino-level3');
 for (const delay of [0, 4, 20]) {
  const trials = [];
  for (const reverse of [false, true]) {
   const document = structuredClone(scene);
   if (reverse) document.entities.reverse();
   const course = courseFromScene(document);
   const driver = createFullRapierLapDriver(course, lapRuntime, delay, reverse ? 60 : 0);
   const { gateTicks, contacts } = await runArduinoLap(driver, course, cokeLap.waypoints);
   context.diagnostic(JSON.stringify({ delay, reverse, gateTicks, contacts }));
   assert.equal(gateTicks.length, 3);
   gateTicks.forEach((tick, i) => assert.ok(Math.abs(tick - cokeLap.gateTicks[i]) < 60));
   assert.ok(contacts.contact > 0 && contacts.supportedImpact > 0);
   if (delay === 0) {
    assert.ok(Math.abs(contacts.contact - coupled.lap.finishContacts.contact) < 60, JSON.stringify(contacts));
    assert.ok(Math.abs(contacts.supportedImpact - coupled.lap.finishContacts.supportedImpact) < 45, JSON.stringify(contacts));
   }
   trials.push({ gateTicks, contacts });
  }
  assert.deepEqual(trials[1], trials[0], 'same start after a running board and reversed document');
 }
});

test('Level 2 transfers momentum and spin to a wandering human before its first turn', () => {
 const scene = compose('arduino-level2');
 const { ball, scale, floor } = courseFromScene(scene);
 const human = scene.entities.find(e => e.id === 'arduino-human-1');
 // Almost +Z, within one microradian of the controlled Newton heading.
 human.steering.wander.seed = 8681745;
 delete ball.steering;
 const scaled = v => v.map(x => x * scale);
 floor.transform.position = scaled([10, -1, 10]);
 ball.physics.linearVelocity = scaled([6, 0, 0]);
 for (const impact of humanContacts.impacts) {
  const y = impact.rolling ? .3 : 2.5;
  human.transform.position = scaled([8, y, 5 + impact.offset]);
  ball.transform.position = scaled([7, y, 5]);
  ball.physics.angularVelocity = [0, 0, impact.rolling ? -20 : 0];
  const runtime = new AgentWorldRuntime({
   schema: scene.schema, id: 'impact', label: 'Ball and human',
   environment: { ground: { visible: false }, physics: scene.environment.physics }, entities: [floor, ball, human],
  });
  const api = createAgentWorldApi(runtime);
  try {
   api.pause(true);
   for (let tick = 1; tick <= (impact.rolling ? 20 : 12); tick++) {
    assert.ok(api.step(TICK_SECONDS).ok);
    if (tick !== 12 && tick !== 20) continue;
    const sample = tick === 12 ? impact.impact : impact.recovery;
    for (const [body, expected] of [[ball, sample.ball], [human, sample.human]]) {
     const state = api.query({ ids: [body.id] })[0];
     const error = (actual, target, unit = scale) => Math.hypot(...target.map((v,i) => v - actual[i] / unit));
     assert.ok(error(state.position, expected.position) < (impact.rolling ? .09 : .032));
     assert.ok(error(state.physics.linearVelocity, expected.velocity) < (impact.rolling ? .35 : impact.first ? .36 : .03));
     // Rapier slips longer on the floor. Check the transient and the recovery separately.
     const spinLimit = !impact.rolling ? .12 : body === ball ? 1.4 : tick === 20 ? .45 : 6;
     assert.ok(error(state.physics.angularVelocity, expected.omega, 1) < spinLimit);
    }
   }
  } finally { runtime.dispose(); }
 }
});

test('Level 2 simultaneous and chained human impacts improve their rolling response', context => {
 const scene = compose('arduino-level2'), course = courseFromScene(scene);
 const { scale } = course;
 const actors = scene.entities.filter(entity => entity.physics?.material === 'human').slice(0, 2);
 const scaled = vector => vector.map(value => value * scale);
 function replay(impact, formerFriction) {
  const ball = structuredClone(course.ball), floor = structuredClone(course.floor);
  delete ball.steering;
  ball.transform.position = scaled([7, impact.rolling ? .3 : 2.5, 5]);
  ball.physics.linearVelocity = scaled([6, 0, 0]);
  ball.physics.angularVelocity = [0, 0, impact.rolling ? -20 : 0];
  floor.transform.position = scaled([10, -1, 10]);
  const humans = actors.map((actor, i) => {
   const body = structuredClone(actor);
   body.transform.position = scaled(impact.starts[i]);
   body.steering.wander.seed = 8681745;
   if (formerFriction) body.physics.friction = .5;
   return body;
  });
  const runtime = new AgentWorldRuntime({
   schema: scene.schema, id: 'crowd-impact', label: 'Ball and two humans',
   environment: { ground: { visible: false }, physics: scene.environment.physics },
   entities: [...(impact.rolling ? [floor] : []), ball, ...humans],
  });
  const api = createAgentWorldApi(runtime);
  const contacts = (a, b) => {
   // Read the active solver contacts instead of inferring them from proximity.
   const handles = [];
   runtime.physicsWorld.readContacts(runtime.entities.get(a.id).body, handles);
   return handles.includes(runtime.entities.get(b.id).body);
  };
  const first = [0, 0];
  let chainContact = 0, count = 0, positionSum = 0, velocitySum = 0, peakSpin = 0;
  try {
   api.pause(true);
   for (let tick = 1; tick <= 20; tick++) {
    assert.ok(api.step(TICK_SECONDS).ok);
    for (let i = 0; i < humans.length; i++) {
     if (!first[i] && contacts(ball, humans[i])) first[i] = tick;
    }
    if (!chainContact && contacts(humans[0], humans[1])) chainContact = tick;
    const expected = impact.samples.find(sample => sample.tick === tick);
    if (!expected) continue;
    const states = [ball, ...humans].map(body => api.query({ ids: [body.id] })[0]);
    const references = [expected.ball, ...expected.humans];
    states.forEach((state, i) => {
     const reference = references[i];
     const error = (value, target, unit = scale) => Math.hypot(...target.map((v, axis) => v - value[axis] / unit));
     positionSum += error(state.position, reference.position) ** 2;
     velocitySum += error(state.physics.linearVelocity, reference.velocity) ** 2;
     if (i > 0) peakSpin = Math.max(peakSpin, error(state.physics.angularVelocity, reference.omega, 1));
     count++;
    });
   }
   assert.deepEqual(first, impact.first);
   assert.equal(chainContact, impact.chainContact);
   return { position: Math.sqrt(positionSum / count), velocity: Math.sqrt(velocitySum / count), peakSpin };
  } finally { runtime.dispose(); }
 }
 for (const impact of crowdContacts.impacts) {
  const before = replay(impact, true), after = replay(impact, false);
  const label = impact.layout + (impact.rolling ? ' rolling' : ' airborne');
  if (impact.rolling) {
   assert.ok(after.position < before.position * .9, label + ' position');
   assert.ok(after.velocity < before.velocity * .95, label + ' velocity');
   assert.ok(after.peakSpin < before.peakSpin * .9, label + ' peak spin');
  } else {
   assert.ok(after.position <= before.position + .005 && after.velocity <= before.velocity + .02, label);
   assert.ok(after.peakSpin <= before.peakSpin + .1, label + ' airborne spin');
  }
  context.diagnostic(JSON.stringify({ label, before, after, contacts: impact.first, chain: impact.chainContact }));
 }
});

test('Level 2 rebounds improve and Level 3 can contacts reduce the stack height error', context => {
 const scenes = [compose('arduino-level2'), compose('arduino-level3')];
 const totals = Array.from({ length: 4 }, () => ({ current: 0, candidate: 0, support: 0 }));
 for (const trial of responses.cases) {
  const scene = scenes[trial.level - 2];
  const input = prepareResponse(scene, trial, true);
  const compare = setup => {
   const runtime = new AgentWorldRuntime({ schema: scene.schema, id: 'response', label: 'Response', entities: [] });
   try { return responseErrors(trial, measureResponse(setup, createAgentWorldApi(runtime))); }
   finally { runtime.dispose(); }
  };
  if (trial.level === 2) {
   const after = compare(input);
   const previous = structuredClone(input);
   for (const e of previous.scene.entities) {
    if (e.tags?.includes('wall')) e.physics.boxEdgeRadius = .0013 * input.scale;
   }
   const before = compare(previous);
   context.diagnostic(JSON.stringify({ name: trial.name, before, after }));
   after.reversed.forEach((tick, i) => {
    const contact = trial.response.block[i];
    assert.ok(contact ? tick > 0 && Math.abs(tick - contact) <= 1 : tick === 0);
   });
   if (trial.name === 'wall-5') {
    assert.ok(after.velocity < .15 && after.spin < .8);
   } else {
    assert.ok(after.velocity < before.velocity * .7 && after.velocity < 1.41);
    assert.ok(after.spin < before.spin * .5 && after.spin < 3.75);
   }
  } else {
   assert.equal(trial.response.frames.at(-1).tick, 3600);
   const departures = trial.name === 'stack-low' ? 2 : 1;
   assert.equal(trial.response.exit.filter(Boolean).length, departures);
   assert.equal(trial.response.sleep.filter(Boolean).length, 10 - departures);
   const prior = cokeContacts.cascade.cases.find(t => t.name === (trial.name === 'drop' ? 'settle' : trial.name));
   for (const frame of trial.response.frames.filter(f => f.tick <= 180)) {
    assert.deepEqual(frame.states, prior.samples.find(sample => sample.tick === frame.tick).targets);
   }
   // loadDefinition spawns these unparented bodies in reverse document
   // order. Check the isolated Web lane and the source board in both
   // directions. In the last case spawn tiles by row, then floor, runway,
   // ball and cans 1..10, like CreateArduinoCourse and ImpactTrace.
   const lane = input.scene.entities;
   const [floor, ...rest] = lane;
   const tiles = rest.slice(0, trial.blocks).sort((a, b) => {
    const [x, , z] = a.transform.position, [u, , v] = b.transform.position;
    return z - v || x - u;
   });
   const runway = scene.entities.find(e => e.id === 'arduino-runway');
   const board = [...tiles, floor, runway, ...rest.slice(trial.blocks)];
   const orders = [lane, [...lane].reverse(), board, [...board].reverse()];
   for (const [i, entities] of orders.entries()) {
    const setup = structuredClone({ ...input, scene: { ...input.scene, entities } });
    const support = compare(setup);
    // Retest the rejected restitution experiment on the same pre-support
    // definitions. The new contacts keep the original motion and mass tuning.
    for (const e of setup.scene.entities) {
     e.tags = e.tags?.filter(tag => tag !== 'arduino-newton-can-support');
    }
    const current = compare(setup);
    for (const e of setup.scene.entities) {
     if (e.id.startsWith('arduino-coke-')) e.physics.restitution = .405;
    }
    const candidate = compare(setup);
    context.diagnostic(JSON.stringify({ collapse: trial.name, order: i, current, candidate, support }));
    totals[i].current += current.heightRms ** 2;
    totals[i].candidate += candidate.heightRms ** 2;
    totals[i].support += support.heightRms ** 2;
    for (const result of [current, support]) {
     assert.ok(result.heightRms < .7 && result.lastHeight < 1.31);
     assert.ok(result.exited <= 5 && result.sleeping >= 3);
    }
   }
  }
 }
 // A lower error in the original Web lane does not transfer to the
 // native creation order. Retain Newton's .4 instead of fitting one lane.
 assert.ok(totals[0].candidate < totals[0].current);
 assert.ok(totals[3].current < totals[3].candidate);
 const mean = key => Math.sqrt(totals.reduce((sum, total) => sum + total[key], 0) / 12);
 assert.ok(mean('support') < mean('current') * .9);
 assert.ok(mean('support') < .29, 'retain the twelve support replays from #247');
 context.diagnostic(JSON.stringify({ formerHeightRms: mean('current'), supportHeightRms: mean('support') }));
});

test('Level 3 can landing restores a flat cap response and preserves partial supports', context => {
 const scene = compose('arduino-level3');
 for (const trial of canPlatformContacts.cases) {
  const setup = prepareImpact(scene, trial, true);
  const runtime = new AgentWorldRuntime({ schema: scene.schema, id: 'support', label: 'Can support', entities: [] });
  try {
   const api = createAgentWorldApi(runtime);
   const replay = measureImpact(setup, api);
   const result = canPlatformErrors(trial, replay);
   const old = structuredClone(setup);
   for (const entity of old.scene.entities) entity.tags = entity.tags?.filter(tag => tag !== 'arduino-newton-can-support');
   const baseline = canPlatformErrors(trial, measureImpact(old, api));
   if (trial.name === 'drop-center') {
    checkCanLanding(trial, replay);
    assert.ok(result.rms < baseline.rms / 5);
    assert.ok(result.end < baseline.end / 5);
    assert.ok(api.load(setup.scene).ok);
    const saved = api.exportDocument();
    assert.ok(saved.entities.find(entity => entity.id === setup.ids[1]).tags.includes('arduino-newton-can-support'));
    checkCanLanding(trial, measureImpact({ ...setup, scene: saved }, api));
   } else if (trial.name === 'drop-edge') {
    // The native cap overlaps the side, but its center remains supported.
    assert.equal(trial.sleep, 86);
    assert.ok(result.rms < .1 && result.end < .05 && result.peakSpin < .2, JSON.stringify(result));
    assert.ok(result.rms < baseline.rms / 5 && result.end < baseline.end / 5);
   } else if (trial.name === 'drop-overhang') {
    assert.ok(result.position[1] < -2 && result.peakSpin > 1, JSON.stringify(result));
   }
   if (trial.name === 'seated-strike') {
    assert.equal(trial.firstBall, 7);
    assert.equal(trial.samples[0].contacts.length, 2);
    assert.equal(trial.samples[0].contacts.reduce((sum, contact) => sum + contact.points.length, 0), 10);
    assert.equal(replay.firstMotion[0], 7);
   }
   context.diagnostic(JSON.stringify({ landing: trial.name, baseline, result }));
  } finally { runtime.dispose(); }
 }
});

test('ArduinoGUI replays simultaneous humans and the Level 3 can stack from Newton', context => {
 const scenes = [compose('arduino-level2'), compose('arduino-level3')];
 const cans = scenes[1].entities.filter(e => e.id.startsWith('arduino-coke-'));
 assert.equal(cans.length, 10);
 assert.ok(cans.every(e => e.tags.includes('arduino-newton-can-rotation')));
 assert.ok(cans.every(e => e.tags.includes('arduino-newton-can-support')));
 assert.ok(scenes[0].entities.filter(e => e.id.startsWith('arduino-coke-')).every(e => e.physics.mass === .01 && !e.tags?.includes('arduino-newton-can-rotation')));
 const stack = impacts.cases.find(t => t.name === 'stack');
 for (const e of cans) {
  const { mass, principalInertia, restitution, friction } = e.physics;
  assert.equal(mass, 1 / 25);
  assert.equal(friction, .9);
  assert.equal(restitution, .4);
  const [x,y,z] = stack.inertia;
  [y,x,z].forEach((moment,i) => assert.ok(Math.abs(principalInertia[i] - moment * mass / stack.mass) < 1e-9));
 }
 const trials = [];
 for (const trial of impacts.cases) {
  const scene = scenes[trial.level - 2];
  const setup = prepareImpact(scene, trial, true);
  const runtime = new AgentWorldRuntime({ schema: scene.schema, id: 'impacts', label: 'Impacts', entities: [] });
  try {
   const api = createAgentWorldApi(runtime);
   const replay = measureImpact(setup, api);
   const result = checkImpact(trial, replay);
   trials.push(result);
   if (['pair', 'triple', 'stack', 'stack-low'].includes(trial.name)) {
    // Reload the pre-port body definitions through the same document path.
    const legacy = structuredClone(setup);
    const targets = new Set(legacy.ids.slice(1));
    for (const target of legacy.scene.entities.filter(e => targets.has(e.id))) {
     if (trial.level === 2) target.physics.angularDamping = .1045;
     else target.physics = { mode: 'dynamic', mass: .01 };
    }
    const previousWorld = new AgentWorldRuntime({ schema: scene.schema, id: 'legacy', label: 'Legacy', entities: [] });
    let previous;
    try { previous = measureImpact(legacy, createAgentWorldApi(previousWorld)); }
    finally { previousWorld.dispose(); }
    for (const [i, sample] of trial.samples.entries()) {
     if (trial.level === 3) {
      const velocity = previous.samples[i].ball.velocity;
      const oldError = Math.hypot(...velocity.map((v,k) => v - sample.ball.velocity[k]));
      assert.ok(result.errors[i].ball[1] < oldError / 10, trial.name);
     } else {
      const oldError = Math.max(...previous.samples[i].targets.map((t,j) =>
       Math.hypot(...t.omega.map((v,k) => v - sample.targets[j].omega[k]))));
      assert.ok(result.errors[i].worst[2] < oldError, trial.name);
     }
    }
   }
  } finally { runtime.dispose(); }
 }
 assert.equal(trials.length, 15);
 // Exercise the full scene with previously allocated body handles as in Studio.
 const loaded = new AgentWorldRuntime(scenes[0]);
 try {
  const api = createAgentWorldApi(loaded);
  for (const name of ['pair', 'triple', 'triple']) {
   const trial = impacts.cases.find(t => t.name === name);
   checkImpact(trial, measureImpact(prepareImpact(scenes[0], trial), api));
  }
 } finally { loaded.dispose(); }
 context.diagnostic(JSON.stringify(trials));
});

test('Level 3 can impacts obey Newton’s measured angular reduction and survive a scene reload', context => {
 const scene = compose('arduino-level3');
 const tag = 'arduino-newton-can-rotation';
 const empty = { schema: scene.schema, id: 'coke-contacts', label: 'Coke contacts', entities: [] };
 const measure = (trial, tagged) => {
  const setup = prepareImpact(scene, trial, true);
  if (!tagged) for (const entity of setup.scene.entities) entity.tags = entity.tags?.filter(value => value !== tag);
  const runtime = new AgentWorldRuntime(empty);
  try { return measureImpact(setup, createAgentWorldApi(runtime)); }
  finally { runtime.dispose(); }
 };
 const poses = [];
 for (const trial of cokeContacts.spin.cases) {
  const previous = summarizeCanSpin(trial, measure(trial, false));
  const current = checkCanSpin(trial, measure(trial, true));
  assert.ok(previous.peak > Math.PI / 4 * 60, trial.name);
  assert.ok(current.rms < previous.rms, trial.name + ' angular velocity error');
  poses.push(current);
  context.diagnostic(JSON.stringify({ before: previous, after: current }));
 }
 // Also exercise the source’s 0.9 reduction independently of contact order.
 const can = structuredClone(scene.entities.find(e => e.id === 'arduino-coke-4'));
 can.transform.position = [0, 20, 0];
 can.physics.angularVelocity = [0, 0, 90];
 const spinScene = { ...empty, environment: { ground: { visible: false }, physics: scene.environment.physics }, entities: [can] };
 const runtime = new AgentWorldRuntime(spinScene);
 try {
  const api = createAgentWorldApi(runtime);
  const saved = api.exportDocument();
  assert.ok(saved.entities[0].tags.includes(tag));
  assert.ok(api.load(saved).ok);
  api.pause(true);
  for (const frame of cokeContacts.spin.free) {
   assert.ok(api.step(TICK_SECONDS).ok);
   const state = api.query({ ids: [can.id] })[0];
   const omega = state.physics.angularVelocity;
   assert.ok(Math.hypot(...omega.map((value, axis) => value - frame.body.omega[axis])) < .004, 'free spin tick ' + frame.tick);
   assert.ok(canRotationError(frame.body.basis, state.rotationDegrees) < .25, 'free spin pose tick ' + frame.tick);
  }
 } finally { runtime.dispose(); }
});

test('Level 3 retains the ten-can cascade and a complete native recording with can contacts', async context => {
 const scene = compose('arduino-level3');
 for (const trial of cokeContacts.cascade.cases) {
  const runtime = new AgentWorldRuntime({ schema: scene.schema, id: 'can-cascade', label: 'Can cascade', entities: [] });
  try {
   const replay = measureImpact(prepareImpact(scene, trial, true), createAgentWorldApi(runtime));
   assert.ok(Math.max(...replay.peakSpin) <= Math.PI / 4 * 60 + .003);
   const errors = replay.samples.flatMap((sample, i) => sample.targets.map((target, j) =>
    Math.hypot(...target.position.map((value, axis) => value - trial.samples[i].targets[j].position[axis]))));
   const rms = Math.sqrt(errors.reduce((sum, error) => sum + error ** 2, 0) / errors.length);
   assert.ok(Number.isFinite(rms));
   if (trial.initial.length === 10) {
    // The bottom can starts inside the platform seam in both source and Web.
    const native = trial.samples.at(-1).targets[0].position;
    const current = replay.samples.at(-1).targets[0].position;
    assert.ok(Math.hypot(...current.map((value, axis) => value - native[axis])) < .15);
   }
   context.diagnostic(JSON.stringify({ cascade: trial.name, positionRms: rms, peakSpin: Math.max(...replay.peakSpin) }));
  } finally { runtime.dispose(); }
 }
 const course = courseFromScene(scene);
 const replay = await runArduinoLap(createRapierLapDriver(course, lapRuntime, false, { withCans: true }),
  course, cokeLap.waypoints, cokeLap.picks);
 assert.equal(replay.gateTicks.length, 3);
 replay.gateTicks.forEach((tick, i) => assert.ok(Math.abs(tick - cokeLap.gateTicks[i]) < 35));
 // Newton reports zero-based construction IDs. Can 8 carries most of
 // the sustained contacts. A matching gate time alone missed the regression.
 const nativeTicks = new Set(cokeLap.canContacts.filter(c=>c.touching.includes(7)).map(c=>c.tick));
 const matched = replay.canContacts.filter(c=>c.touching.includes(7) && nativeTicks.has(c.tick)).length;
 assert.ok(Math.abs(replay.canContacts.length-cokeLap.canContacts.length)<110);
 assert.ok(matched>0, 'can 8 should touch in the same part of the lap');
 context.diagnostic(JSON.stringify({sameCanAndTick:matched}));
 assert.equal(replay.contacts.contact, replay.canContacts.length);
 // Preserve the contact duration recovered in #248 and the newly
 // measured simultaneous loaded contacts, along with the gate/pose limits.
 assert.ok(replay.contacts.contact >= 123 && replay.contacts.contact <= coupled.lap.contacts.contact + 30);
 assert.ok(replay.contacts.supportedImpact >= 120);
 assert.ok(replay.contacts.longest >= 45);

 const errors = cokeLap.samples.map(([tick, ...point]) =>
  Math.hypot(...replay.positions[tick - 1].map((value, axis) => value - point[axis])));
 const rms = Math.sqrt(errors.reduce((sum, error) => sum + error ** 2, 0) / errors.length);
 const peak = Math.max(...errors);
 assert.ok(rms < 1 && peak < 2.3);
 context.diagnostic(JSON.stringify({ gates: replay.gateTicks, nativeGates: cokeLap.gateTicks, contacts: replay.contacts, rms, peak }));
});

test('Level 3 measures simultaneous impacts and sustained supported pushes on the source board', async context => {
 const scene = compose('arduino-level3');
 const empty = { schema: scene.schema, id: 'coupled', label: 'Coupled contacts', entities: [] };
 for (const trial of coupled.cases) {
  const setup = prepareCoupledTrial(scene, trial);
  const runtime = new AgentWorldRuntime(empty);
  const api = createAgentWorldApi(runtime);
  try {
   assert.ok(api.load(setup.scene).ok);
   api.pause(true);
   const [id, targetId] = setup.ids;
   const collider = runtime.physicsWorld.bodies.get(runtime.entities.get(targetId).body).colliders[0].collider;
   const originalFriction = collider.friction();
   let thrust = 0;
   const frames = [];
   let hit;
   for (let tick = 1; tick <= trial.steps; tick++) {
    thrust = trial.held ? advanceNativeBallThrottle(thrust, true, TICK_SECONDS) : 0;
    frames.push({ tick, ...stepCanContactFrame({ id, canIds: [targetId], targetId,
     headingDegrees: trial.held ? 90 : undefined, thrust }, runtime, api) });
    assert.equal(collider.friction(), originalFriction, trial.name + ' restores authored friction after step ' + tick);
    if (tick === trial.contacts.first) {
     const { linearVelocity, angularVelocity } = api.query({ ids: [targetId] })[0].physics;
     const error = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
     hit = { velocity: error(linearVelocity.map(v => v / setup.scale), trial.firstImpact.can.velocity),
      spin: error(angularVelocity, trial.firstImpact.can.omega) };
    }
   }
   const actual = summarizeCanContacts(frames);
   assert.ok(Math.abs(actual.first - trial.contacts.first) <= 1, trial.name);
   assert.ok(actual.supportedImpact > 0 && Number.isFinite(hit.velocity) && Number.isFinite(hit.spin), trial.name);
   if (trial.name.endsWith('strike')) assert.ok(Math.abs(actual.contact - trial.contacts.contact) <= 2, trial.name);
   context.diagnostic(JSON.stringify({ name: trial.name, native: trial.contacts, rapier: actual, hit }));
  } finally { runtime.dispose(); }
 }
 let supportDurationError = 0;
 for (const window of coupled.lap.windows) {
  const setup = prepareCoupledWindow(scene, window);
  const runtime = new AgentWorldRuntime(setup.scene);
  try {
   const api = createAgentWorldApi(runtime);
   api.pause(true);
   const actual = await replayCoupledWindow(window, setup, cokeLap.picks,
    frame => stepCanContactFrame(frame, runtime, api));
   checkCoupledWindow(window, actual);
   supportDurationError += Math.abs(actual.supported - window.contacts.supported);
   context.diagnostic(JSON.stringify({ begin: window.begin, end: window.end, can: window.can, native: window.contacts, rapier: actual }));
  } finally { runtime.dispose(); }
 }
 assert.ok(supportDurationError / coupled.lap.windows.length <= 6, 'average supported contact duration');
});

if (process.env.GRAPHYSX_NEWTON_LAP_PROBE) {
 test('Newton reproduces the detailed can contacts, four course windows and delayed starts', async context => {
  const exe = path.resolve(process.env.GRAPHYSX_NEWTON_LAP_PROBE);
  const grid = path.join(process.env.GRAPHYSX_NEWTON_ARCHIVE, 'StockRoom', 'Level3_base.ASCII');
  const raw = JSON.parse(execFileSync(exe, ['--arduino-coupled-witness', path.dirname(grid)],
   { cwd: path.dirname(exe), maxBuffer: 5 * 1024 * 1024 }));
  assert.deepEqual(summarizeNativeTrials(raw), { version: coupled.version, dt: coupled.dt, cases: coupled.cases });
  const course = courseFromScene(compose('arduino-level3'));
  const frames = [];
  const driver = await createNewtonLapDriver(exe, grid, course, { detailed: true, onFrame: frame => frames.push(frame) });
  const lap = await runArduinoLap(driver, course, cokeLap.waypoints, cokeLap.picks);
  assert.deepEqual(lap.gateTicks, cokeLap.gateTicks);
  assert.deepEqual(lap.canContacts, cokeLap.canContacts);
  assert.deepEqual(summarizeNativeLap(frames, lap.gateTicks.at(-1)), coupled.lap);
  for (const expected of coupled.delayedStarts) {
   const trace = [];
   const driver = await createNewtonLapDriver(exe, grid, course, { delay: expected.delay, onFrame: frame => trace.push(frame) });
   const replay = await runArduinoLap(driver, course, cokeLap.waypoints, undefined, { finishTailTicks: 100 });
   const result = { delay: expected.delay, gateTicks: replay.gateTicks, steps: trace.length,
    contacts: summarizeCanContacts(trace.map(frame => nativeContactFrame(frame))) };
   assert.deepEqual(result, expected);
   context.diagnostic(JSON.stringify(result));
  }
 });
 test('Newton reproduces the Level 2 impacts and Level 3 platform lap', async context => {
  const exe = path.resolve(process.env.GRAPHYSX_NEWTON_LAP_PROBE);
  const grid = path.join(process.env.GRAPHYSX_NEWTON_ARCHIVE, 'StockRoom', 'Level3_base.ASCII');
  const sha = async file => createHash('sha256').update(await fs.readFile(file)).digest('hex');
  assert.equal(await sha(grid), platformLap.gridSha256);
  assert.equal(await sha(grid), cokeLap.gridSha256);
  assert.equal(await sha(path.join(path.dirname(exe), 'newton_d.dll')), fullLaps.newtonDllSha256);
  const stockRoom = path.dirname(grid);
  const sources = JSON.parse(await fs.readFile('scripts/fixtures/arduino-impact-sources.json', 'utf8'));
  for (const [file, digest] of Object.entries(sources.gitBlobSha256)) {
   const bytes = execFileSync('git', ['--no-optional-locks', '-C', process.env.GRAPHYSX_NEWTON_ARCHIVE,
    'show', sources.revision + ':' + file], { maxBuffer: 16 * 1024 * 1024 });
   assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, file);
  }
  assert.equal(await sha(path.join(stockRoom, 'Level2_base.ASCII')), '10edaabccaa3c62ab1db44c89c8b258801aedd27d9abf552002b3191a43fee23');
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-response', stockRoom], { cwd: path.dirname(exe) })), responses);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-platform-witness', stockRoom], { cwd: path.dirname(exe) })), canPlatformContacts);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-impacts', stockRoom], { cwd: path.dirname(exe) })), impacts);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-can-cascade', stockRoom], { cwd: path.dirname(exe) })), cokeContacts.cascade);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-can-spin', stockRoom], { cwd: path.dirname(exe) })), cokeContacts.spin);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-human'], { cwd: path.dirname(exe) })), humanContacts);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-crowd'], { cwd: path.dirname(exe) })), crowdContacts);
  assert.deepEqual(JSON.parse(execFileSync(exe, ['--arduino-reset'], { cwd: path.dirname(exe) })), rescueNewton);
  const course = courseFromScene(compose('arduino-level3'));
  const native = await runArduinoLap(await createNewtonLapDriver(exe, grid, course),
   course, platformLap.waypoints, undefined, { finishTailTicks: platformLap.finishTailTicks });
  assert.deepEqual(native.gateTicks, platformLap.gateTicks);
  const options = { withCans: true };
  const nativeCans = await runArduinoLap(await createNewtonLapDriver(exe, grid, course, options),
   course, cokeLap.waypoints, undefined, { finishTailTicks: cokeLap.finishTailTicks });
  assert.deepEqual(nativeCans.picks, cokeLap.picks);
  assert.deepEqual(nativeCans.gateTicks, cokeLap.gateTicks);
  assert.deepEqual(nativeCans.canContacts, cokeLap.canContacts);
  for (const [tick, ...point] of cokeLap.samples) assert.deepEqual(nativeCans.positions[tick - 1], point);
  const replayCans = await runArduinoLap(createRapierLapDriver(course, lapRuntime, false, options),
   course, cokeLap.waypoints, cokeLap.picks);
  const canErrors = compareLapPositions(nativeCans, replayCans);
  assert.equal(replayCans.gateTicks.length, 3);
  assert.ok(canErrors.rms < .95 && canErrors.peak < 2.3);
  context.diagnostic(JSON.stringify({ nativeCans: nativeCans.gateTicks, replayCans: replayCans.gateTicks,
   nativeContactTicks: nativeCans.canContacts.length, rapierContactTicks: replayCans.canContacts.length, ...canErrors }));
  const rings = course.scene.entities.filter(e => e.tags.includes('arduino-ring'))
   .map(e => course.toSource(e.transform.position));
  const pickups = [];
  native.positions.forEach((p, i) => {
   const hit = rings.findIndex(q => Math.hypot(...q.map((v,k) => v - p[k])) < .6);
   if (hit >= 0) {
    rings.splice(hit, 1);
    pickups.push(i + 1);
   }
  });
  assert.deepEqual(pickups, [97, 142, 194]);
  assert.deepEqual(native.picks, platformLap.picks);
  for (const [tick, ...point] of platformLap.samples) assert.deepEqual(native.positions[tick-1], point);
  const replay = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, [], native.picks);
  const errors = compareLapPositions(native, replay);
  assert.ok(errors.peak < .15 && errors.rms < .07);
  const original = courseFromScene(structuredClone(course.scene));
  original.ball.physics.linearDamping = original.ball.physics.angularDamping = .1045;
  const sharp = await runArduinoLap(createRapierLapDriver(original, lapRuntime, true), original, [], native.picks);
  const before = compareLapPositions(native, sharp);
  assert.ok(errors.rms < before.rms / 10);
  context.diagnostic(JSON.stringify({ gates: native.gateTicks, pickups, before, errors }));
 });
 test('ArduinoGUI replays two native mouse tapes on each board with improved junction contacts', async context => {
  const executable = path.resolve(process.env.GRAPHYSX_NEWTON_LAP_PROBE);
  const archive = process.env.GRAPHYSX_NEWTON_ARCHIVE;
  assert.ok(archive, 'Set GRAPHYSX_NEWTON_ARCHIVE to the historical StockRoom checkout');
  const dll = await fs.readFile(path.join(path.dirname(executable), 'newton_d.dll'));
  assert.equal(createHash('sha256').update(dll).digest('hex'), fullLaps.newtonDllSha256);
  for (const level of [1, 2]) {
   const course = courseFromScene(compose(`arduino-level${level}`));
   for (const route of fullLaps.routes) {
    const grid = path.join(archive, 'StockRoom', `Level${level}_base.ASCII`);
    const native = await runArduinoLap(await createNewtonLapDriver(executable, grid, course), course, route.waypoints);
    assert.deepEqual(native.gateTicks, route.newtonGateTicks[level]);
    if (level === 1 && route.id === westLap.routeId) {
     assert.deepEqual(native.picks, westLap.picks);
     assert.deepEqual(native.positions, westLap.positions);
    }
    const sharp = await runArduinoLap(createRapierLapDriver(course, lapRuntime, true), course, route.waypoints, native.picks);
    const rounded = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, route.waypoints, native.picks);
    const before = compareLapPositions(native, sharp);
    const after = compareLapPositions(native, rounded);
    assert.equal(rounded.gateTicks.length, 3, `Level ${level}, ${route.id}`);
    assert.ok(after.rms < before.rms, `Level ${level}, ${route.id} RMS ${before.rms} to ${after.rms}`);
    context.diagnostic(JSON.stringify({ level, route: route.id, native: native.seconds, sharp: sharp.seconds,
     rounded: rounded.seconds, before, after }));
   }
  }
 });

 test('the archived Newton DLL reproduces the complete Level 1 diagonal recording', async context => {
  const course = courseFromScene(compose('arduino-level1'));
  const grid = path.join(process.env.GRAPHYSX_NEWTON_ARCHIVE, 'StockRoom', 'Level1_base.ASCII');
  const native = await runArduinoLap(
   await createNewtonLapDriver(process.env.GRAPHYSX_NEWTON_LAP_PROBE, grid, course),
   course, diagonalLap.waypoints, undefined, { finishTailTicks: diagonalLap.finishTailTicks },
  );
  assert.deepEqual(native.gateTicks, diagonalLap.gateTicks);
  assert.deepEqual(native.picks, diagonalLap.picks);
  const replay = await runArduinoLap(createRapierLapDriver(course, lapRuntime), course, diagonalLap.waypoints, native.picks);
  const errors = compareLapPositions(native, replay);
  assert.equal(replay.gateTicks.length, 3);
  assert.ok(errors.rms < .3 && errors.peak < .7, `Diagonal position errors ${JSON.stringify(errors)}`);
  context.diagnostic(JSON.stringify({ newton: native.seconds, rapier: replay.seconds, ...errors }));
 });
}

test('ArduinoGUI follows the archived Newton course replay away from the start seam', async () => {
 const baseline = JSON.parse(await fs.readFile('scripts/fixtures/arduino-course-newton.json', 'utf8'));
 for (const { level, size: [width, depth], start, samples } of baseline.runs) {
  const scene = compose(`arduino-level${level}`);
  const { subjectId } = scene.rules;
  const player = scene.entities.find(entity => entity.id === subjectId);
  const scale = player.geometry.radius / .3;
  const [x, y, z] = start;
  const centered = x !== 5;
  const spawn = [(x - width / 2) * scale, y * scale, (z - depth / 2) * scale];
  if (!centered) assert.deepEqual(player.transform.position, spawn);
  const { arrowId, ...steering } = player.steering;
  assert.ok(arrowId);
  const scenery = scene.entities.filter(entity => /^ballz-floor$|^archive-level3-floor$/.test(entity.id)
   || entity.tags?.some(tag => tag === 'wall' || tag === 'platform'));
  const runtime = new AgentWorldRuntime({
   schema: 'graphysx.agent-world/v2', id: 'newton-course', label: 'ArduinoGUI collision replay',
   environment: { ground: { visible: false }, physics: scene.environment.physics },
   entities: [...scenery, { ...player, steering, transform: { ...player.transform, position: spawn } }],
  });
  const api = createAgentWorldApi(runtime);
  api.pause(true);
  const expected = new Map(samples.map(([step, ...position]) => [step, position]));
  let throttle = 0;
  let step = 0;
  try {
   for (const { ticks, held, heading } of baseline.phases) {
    for (let frame = 0; frame < ticks; frame++) {
     throttle = advanceNativeBallThrottle(throttle, held, baseline.dt);
     assert.ok(api.steerLive(subjectId, { headingDegrees: heading, thrust: throttle, turn: 0 }).ok);
     assert.ok(api.step(baseline.dt).ok);
     step++;
     if (!expected.has(step)) continue;
     const [nx, ny, nz] = expected.get(step);
     const pose = runtime.getEntityObject(subjectId).position;
     const error = Math.hypot(pose.x / scale + width / 2 - nx, pose.y / scale - ny, pose.z / scale + depth / 2 - nz);
     // Levels 1 and 2 can leave the wall on different sides after the
     // authored start on a seam. Still check settling before input.
     if (centered || level === 3 || step <= 60) {
      const tolerance = step <= 60 ? .1 : .3;
      assert.ok(error < tolerance, `Level ${level}, start ${start}, tick ${step}: ${error} > ${tolerance}`);
     }
    }
   }
  } finally {
   runtime.dispose();
  }
 }
});

test('ArduinoGUI only launches from the floor or a platform, including earlier Level 3 saves', () => {
 for (const level of [1,2,3]) {
  const {entities, rules, environment} = compose('arduino-level'+level);
  const player = entities.find(e => e.id === rules.subjectId);
  const scale = level === 3 ? 1 : 2.4;
  assert.equal(player.steering.jumpImpulse, 275*scale/60);
  const {arrowId: _arrow, ...steering} = player.steering;
  const runtime = new AgentWorldRuntime({
   schema:'graphysx.agent-world/v2', id:'arduino-jump', label:'ArduinoGUI jump',
   environment:{ground:{visible:false},physics:environment.physics},
   rules:{schema:'graphysx.agent-rules/v1',subjectId:player.id,completion:'manual',
    presentation:{...rules.presentation,hud:{fields:['time']},lastLapTrace:false}},
   entities:[
    {...player,steering,transform:{position:[0,3,0]}},
    {id:'surface',type:'box',tags:level===3?['platform']:[],transform:{position:[0,-.5,0]},
     geometry:{width:10,height:1,depth:10},physics:{mode:'static',material:level===3?'wall':'ground'}},
   ],
  });
  const api = createAgentWorldApi(runtime);
  const jump = () => {
   assert.ok(api.steer(player.id,{jump:1}).ok);
   return api.query({ids:[player.id]})[0].physics.linearVelocity[1];
  };
  try {
   api.pause(true);
   assert.equal(jump(),0);
   assert.ok(api.step(4).ok);
   const impulse = jump();
   assert.ok(Math.abs(impulse-player.steering.jumpImpulse)<.2);
   api.step(1/60);
   assert.ok(jump()<impulse);
  } finally { runtime.dispose(); }
 }
});

test('the open edge of Level 1 lets a rolling ball fall into the rescue path', () => {
 const d = compose('arduino-level1'), id = d.rules.subjectId;
 const ball = d.entities.find(e => e.id === id);
 ball.transform.position = [-12,.74,-22];
 ball.physics.linearVelocity = [0,0,-6];
 const runtime = new AgentWorldRuntime(d);
 const api = createAgentWorldApi(runtime);
 try {
  api.pause(true);
  for(let i=0;i<240 && !api.rules.status().rescue.active;i++) api.step(1/60);
  assert.ok(api.rules.status().rescue.active);
  assert.ok(api.query({ids:[id]})[0].position[2]<-24);
 } finally {runtime.dispose();}
});

test('the rescue follows the measured TV3D target history and rewinds each time', context => {
 const scene = compose('arduino-level2'), course = courseFromScene(scene);
 const { scale } = course;
 const authored = scene.rules.rescue;
 const rule = {
  ...authored, takeoff: authored.takeoff.map(course.toSource),
  belowY: authored.belowY / scale, minimumY: authored.minimumY / scale, catchRadius: authored.catchRadius / scale,
 };
 const native = rescueNewton.rescue;
 assert.deepEqual(rule.takeoff, [[30,.5,5],[30,.5,10],[32,2,20],[36,4,30]]);
 for (const witness of rescueTv3d.runs) {
  const controller = new PathRescue(rule);
  const starts = [], catches = [];
  let fallIndex = 0, peak = 0;
  for (let tick = 1; tick <= witness.poses.at(-1).tick; tick++) {
   const point = native.fall[witness.bounded ? Math.min(fallIndex, native.belowMinimum - 1) : fallIndex];
   const target = new Vector3(...point);
   if (witness.bounded) target.y = Math.max(target.y, rule.minimumY);
   if (witness.bounded && controller.completed > 0) { target.x -= 24; target.z += 10; }
   const wasActive = controller.active, previousPosition = controller.position.clone();
   const caught = controller.step(target, 1 / rescueTv3d.tickHz);
   if (!wasActive && controller.active) starts.push(tick);
   if (caught) {
    const expected = witness.catches[catches.length];
    assert.ok(expected, 'unexpected catch');
    assert.ok(previousPosition.distanceTo(new Vector3(...expected.position)) < .002);
    assert.ok(previousPosition.distanceTo(target) <= rule.catchRadius);
    assert.deepEqual(controller.position.toArray(), rule.takeoff[0]);
    catches.push(tick);
    fallIndex = 0;
   } else fallIndex++;
   const expected = witness.poses.find(sample => sample.tick === tick);
   if (expected) {
    assert.equal(controller.active, expected.active, 'active at tick ' + tick);
    assert.equal(controller.completed, expected.completed);
    const error = controller.position.distanceTo(new Vector3(...expected.plane));
    assert.ok(error < .002, 'TV3D position error ' + error + ' at tick ' + tick);
    peak = Math.max(peak, error);
   }
  }
  assert.deepEqual(starts, witness.starts);
  assert.deepEqual(catches, witness.catches.map(event => event.tick));
  assert.equal(controller.completed, witness.completed);
  context.diagnostic(JSON.stringify({ bounded: witness.bounded, starts, catches, peak }));
 }
});

if (process.env.GRAPHYSX_TV3D_RESCUE_PROBE) {
 test('the pinned TV3D DLL reproduces the dynamic rescue trace', async () => {
  const exe = path.resolve(process.env.GRAPHYSX_TV3D_RESCUE_PROBE);
  const library = JSON.parse(await fs.readFile('scripts/fixtures/suzanne-airplane/tv3d-motion.json', 'utf8')).library;
  assert.equal(createHash('sha256').update(await fs.readFile(path.join(path.dirname(exe), 'TV3D65.dll'))).digest('hex'), library.sha256);
  const trace = JSON.parse(execFileSync(exe, ['trace', path.resolve(rescueNewtonPath)], { cwd: path.dirname(exe) }));
  assert.deepEqual(trace, rescueTv3d);
 });
}

test('a rescued Level 2 ball retains its falling spin and clears its linear velocity', context => {
 const scene = compose('arduino-level2'), course = courseFromScene(scene);
 const { scale, ball: sourceBall } = course;
 const native = rescueNewton.rescue, rule = scene.rules.rescue;
 const toWeb = ([x, y, z]) => [(x - 10) * scale, y * scale, (z - 10) * scale];
 const ball = structuredClone(sourceBall);
 delete ball.steering;
 ball.transform.position = toWeb(native.start);
 ball.physics.linearVelocity = native.velocity.map(value => value * scale);
 ball.physics.angularVelocity = native.omega;
 const plane = scene.entities.find(entity => entity.id === rule.planeId);
 const world = new AgentWorldRuntime({
  schema: scene.schema, id: 'rescue-physics', label: 'Newton rescue witness',
  environment: { ground: { visible: false }, physics: scene.environment.physics },
  entities: [plane, ball],
  rules: { schema: scene.rules.schema, subjectId: ball.id, completion: 'manual', spawn: scene.rules.spawn, rescue: rule },
 });
 const api = createAgentWorldApi(world);
 let startTick = 0, catchTick = 0, peakFallError = 0, beforeCaptureSpin = 0;
 try {
  api.pause(true);
  for (let tick = 1; tick <= 360; tick++) {
   const before = api.query({ ids: [ball.id] })[0];
   assert.ok(api.step(TICK_SECONDS).ok);
   const state = api.query({ ids: [ball.id] })[0], progress = api.rules.status().rescue;
   if (!startTick && progress.active) startTick = tick;
   if (tick <= 60) {
    peakFallError = Math.max(peakFallError, Math.hypot(...course.toSource(state.position).map((value, axis) => value - native.fall[tick - 1][axis])));
   }
   if (progress.completed) {
    catchTick = tick;
    beforeCaptureSpin = before.physics.angularVelocity[2];
    assert.deepEqual(state.position, scene.rules.spawn.position);
    assert.deepEqual(state.physics.linearVelocity, [0, 0, 0]);
    assert.ok(Math.abs(state.physics.angularVelocity[2] - beforeCaptureSpin) < .03);
    assert.ok(Math.abs(state.physics.angularVelocity[2]) > 3);
    assert.deepEqual(api.query({ ids: [plane.id] })[0].position, rule.takeoff[0]);
    break;
   }
  }
  assert.equal(native.after.omega[2], native.before.omega[2]);
  assert.ok(peakFallError < .15);
  assert.ok(Math.abs(startTick - native.belowY) <= 2);
  assert.ok(catchTick > startTick && Math.abs(catchTick - rescueTv3d.runs[1].catches[0].tick) < 8);
  context.diagnostic(JSON.stringify({ startTick, catchTick, peakFallError, beforeCaptureSpin }));
 } finally { world.dispose(); }
});

test('the open rescue spline matches TV3D samples and the catch preserves the current run', () => {
 const nodes = [[30,.5,5],[30,.5,10],[32,2,20],[36,4,30],[10,-6,9]].map(point => new Vector3(...point));
 const out = new Vector3();
 for (const [phase, expected] of [[.25,[29.953125,.46484375,5.78125]],[1.5,[30.75,1.125,14.6875]],[3.75,[15.375,-3.921875,13.5]]]) {
  assert.deepEqual(sampleRescuePath(nodes,phase,out).toArray(),expected);
 }
 for (const level of ['arduino-level1','arduino-level2','arduino-level3']) {
  const d = compose(level), {rules} = d, rescue = rules.rescue;
  const world = new AgentWorldRuntime(d), api = createAgentWorldApi(world);
  const pose = (id, position) => world.applyHostPoses([{id,position,quaternion:[0,0,0,1]}]);
  try {
   const half = d.entities.find(entity => entity.id === rules.checkpoints[0].triggerId);
   const ring = d.entities.find(entity => entity.id === 'arduino-ring-01');
   pose(rules.subjectId, ring.transform.position); api.step(1/60);
   assert.equal(api.rules.status().collected.length,1);
   pose(rules.subjectId, half.transform.position); api.step(1/60);
   assert.equal(api.rules.status().checkpointIndex,1);
   pose(rules.subjectId, [80,rescue.belowY-.1,6]); api.step(.3);
   assert.deepEqual(api.rules.status().rescue,{active:true,completed:0});
   assert.notDeepEqual(api.query({ids:[rescue.planeId]})[0].position,rescue.takeoff[0]);
   const liveTime = api.rules.status().elapsedSeconds;
   for (let i=0;i<240 && api.rules.status().rescue.active;i++) api.step(1/60);
   assert.deepEqual(api.rules.status().rescue,{active:false,completed:1});
   assert.deepEqual(api.query({ids:[rules.subjectId]})[0].position,rules.spawn.position);
   assert.equal(api.rules.status().checkpointIndex,1);
   assert.equal(api.rules.status().collected.length,1);
   assert.deepEqual(api.query({ ids: [rescue.planeId] })[0].position, rescue.takeoff[0]);
   assert.ok(api.rules.status().elapsedSeconds>liveTime);
   assert.equal(api.exportDocument().entities.find(entity=>entity.id===rescue.planeId).transform.position[1],rescue.takeoff[0][1]);
   assert.ok(api.rules.reset().ok);
   assert.deepEqual(api.rules.status().rescue,{active:false,completed:0});
   assert.deepEqual(api.query({ids:[rescue.planeId]})[0].position,rescue.takeoff[0]);
  } finally { world.dispose(); }
 }
});

test('Level 2 flames round-trip as groups and advance exactly one cell per fifteenth second', () => {
 const definition = compose('arduino-level2');
 const flames = definition.entities.filter(entity => entity.billboardCycle);
 assert.equal(flames.length,10);
 const world = new AgentWorldRuntime(definition), api = createAgentWorldApi(world);
 try {
  const flame = world.getEntityObject(flames[0].id).children[0];
  const initial = flame.material.map.offset.toArray();
  api.step(1/15);
  assert.ok(Math.abs(flame.material.map.offset.x-initial[0]-1/8)<1e-10);
  api.step(49/15);
  assert.deepEqual(flame.material.map.offset.toArray(),initial);
  const ordered = entities => entities.filter(entity=>entity.billboardCycle).sort((a,b)=>a.id.localeCompare(b.id));
  assert.deepEqual(ordered(api.exportDocument().entities),ordered(flames));
 } finally { world.dispose(); }
});

test('Level 2 composes ten dynamic wandering humans and preserves their authored seeds', () => {
 const definition = compose('arduino-level2');
 const humans = definition.entities.filter(entity => /^arduino-human-\d+$/.test(entity.id));
 const {actor, turn, nativeProbe} = source.arduinoHumanMotion;
 const scale = definition.rules.collectibles.proximityRadius / .6;
 assert.equal(humans.length, 10);
 assert.ok(!definition.entities.some(entity => /^arduino-human-\d+-route$/.test(entity.id)));
 for (const human of humans) {
  const [x,y,z] = human.transform.position;
  assert.ok([x,z].every(value => Math.abs(value) <= (10 - actor.spawnInset) * scale));
  assert.equal(y, actor.spawnY * scale);
  assert.equal(human.physics.mode, 'dynamic');
  assert.equal(human.physics.mass, actor.mass);
  assert.equal(human.physics.material, 'human');
  assert.equal(human.physics.restitution, .4);
  assert.equal(human.physics.friction, .9);
  assert.ok(human.physics.principalInertia.every(i => Math.abs(i / scale ** 2 - .0021) < 1e-9));
  assert.equal(human.physics.linearDamping, nativeProbe.linearDamping);
  assert.equal(human.steering.force, actor.force * scale);
  assert.equal(human.steering.wander.turnEveryTicks, turn.turnEveryTicks);
  assert.equal(human.steering.wander.maxTurnDegrees, turn.maxTurnDegrees);
  assert.ok(Number.isInteger(human.steering.wander.seed));
  assert.ok(!human.steering.waypoints);
 }
 const moving = structuredClone(humans[0]);
 moving.transform.position = [0,20,0];
 moving.steering.wander.seed = 0xdeca4;
 moving.steering.speedCap = .1;
 const fixture = {schema:'graphysx.agent-world/v2',id:'arduino-wander-proof',label:'Arduino wander proof',entities:[moving]};
 const world = new AgentWorldRuntime(fixture), other = new AgentWorldRuntime(fixture);
 const api = createAgentWorldApi(world);
 const read = () => api.query({ids:[moving.id]})[0];
 try {
  const initial = read().steering.headingDegrees;
  const probe = nativeProbe.beforeFirstTurn;
  assert.ok(api.step(probe.tick / turn.physicsHz).ok);
  const beforeTurn = read(), horizontal = vector => Math.hypot(vector[0],vector[2]) / scale;
  assert.equal(beforeTurn.steering.headingDegrees, initial);
  assert.ok(Math.abs(horizontal(beforeTurn.position) - Math.hypot(...probe.displacementXZ)) < .002);
  assert.ok(Math.abs(horizontal(beforeTurn.physics.linearVelocity) - Math.hypot(...probe.velocityXZ)) < .006);
  assert.ok(api.step(1 / turn.physicsHz).ok);
  const changed = (read().steering.headingDegrees - initial + 540) % 360 - 180;
  assert.ok(Math.abs(changed) > .01 && Math.abs(changed) <= turn.maxTurnDegrees);

  // Different render frequencies still advance the turn clock by simulation time.
  for (let tick = 0; tick < 11; tick++) other.update(1 / 30);
  assert.ok(api.step(1 / turn.physicsHz).ok);
  assert.equal(world.steeringHeadingOf(moving.id), other.steeringHeadingOf(moving.id));
  const saved = api.exportDocument();
  assert.deepEqual(saved.entities[0].steering.wander, moving.steering.wander);
  assert.doesNotThrow(() => validateStoredSceneDefinition(saved));
  saved.entities[0].steering.wander.seed = -1;
  assert.throws(() => validateStoredSceneDefinition(saved), /seed/);
 } finally { world.dispose(); other.dispose(); }
});
test('source lap zones use the original rotated-box AABB, not thin oriented gates',async()=>{
 for(const id of ['scene3d-suzanne1','scene3d-suzanne2']){const d=compose(id),original=JSON.parse(await fs.readFile('src/content/'+(id.endsWith('1')?'suzanne1':'suzanne2')+'-ascii-scene.json')),g=original.sceneDefaults.gates;
  assert.equal(d.rules.presentation.lastLapTrace, true);
  for(const [name,a,b]of [['half',g.halfStart,g.halfEnd],['finish',g.finishStart,g.finishEnd]]){
   const e=d.entities.find(e=>e.id==='native-'+name+'-zone'),dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
   assert.ok(Math.abs(e.geometry.width-(Math.abs(dx)+.1*Math.abs(dz/length))*2.4)<1e-10);
   assert.ok(Math.abs(e.geometry.depth-(Math.abs(dz)+.1*Math.abs(dx/length))*2.4)<1e-10);assert.equal(e.geometry.height,24);
  }
 }
});

test('both Scene3D games export the original roll torque, cage and jump impulse', () => {
  for (const profile of ['scene3d-suzanne1', 'scene3d-suzanne2']) {
    const { entities, rules } = compose(profile);
    const player = entities.find(entity => entity.id === rules.subjectId);
    const cage = entities.find(entity => entity.parentId === player.id && entity.type === 'model');
    const arrow = entities.find(entity => entity.id === player.steering.arrowId);
    assert.equal(player.geometry.radius, .3 * 2.4);
    assert.equal(player.physics.mass, 1);
    assert.equal(player.steering.driveMode, 'torque');
    assert.equal(player.steering.force, .5 * 2.4 ** 2);
    assert.equal(player.steering.jumpImpulse, 275 * 2.4 / 60);
    assert.equal(cage.asset.id, 'archive-suzanne2-super-cage');
    assert.equal(cage.asset.fitSize, player.geometry.radius * 2);
    assert.equal(arrow.asset.id, 'archive-ballfire');
    assert.equal(arrow.asset.fitSize, player.geometry.radius * 1.5);
  }
});

test('both Suzanne profiles save the measured contact pairs and fixed ASCII walls', () => {
  for (const profile of ['scene3d-suzanne1', 'scene3d-suzanne2']) {
    const scene = compose(profile), { entities, rules } = scene;
    const player = entities.find(entity => entity.id === rules.subjectId);
    const floor = entities.find(entity => entity.tags.includes('floor') && entity.physics?.material === 'ground');
    const walls = entities.filter(entity => entity.tags.includes('wall') && entity.physics?.material === 'wall');
    const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);
    const pair = (surface, expectedFriction, expectedRebound) => {
      close(Math.sqrt(player.physics.friction * surface.physics.friction), expectedFriction);
      close(Math.sqrt(player.physics.restitution * surface.physics.restitution), expectedRebound);
    };
    assert.equal(walls.length, profile.endsWith('1') ? 208 : 315);
    const plane = entities.find(e => e.id === 'native-suzanne-airplane-body');
    assert.deepEqual(scene.environment.physics.gravity,[0,-9.81*2.4,0]);
    close(floor.transform.position[1],-1.05*2.4);
    close(floor.geometry.height,2*2.4);
    for (const entity of [player,plane]) {
      assert.ok(entity.tags.includes('scene3d-newton-rotation'));
      for (const key of ['linearDamping','angularDamping'])
        close(1/(1+entity.physics[key]/60), Math.sqrt(1-.02*.1045));
    }
    assert.equal(plane.mesh.positions.length,33);
    assert.equal(plane.mesh.indices.length,54);
    pair(plane,.5,.3);
    for (const moment of player.physics.principalInertia) close(moment, .0105 * 2.4 ** 2);
    assert.ok(player.steering.angularSpeedCap > 34.5, 'the measured glancing hit must keep its spin');
    pair(floor, .5, .3);
    for (const wall of walls) {
      assert.equal(wall.physics.mode, 'static');
      assert.equal(wall.physics.mass, 0);
      pair(wall, .8, .4);
    }
    assert.doesNotThrow(() => validateStoredSceneDefinition(scene));
  }
});

test('measured Newton bounces and oblique spin are reproduced by the Rapier adapter', () => {
  execFileSync(process.execPath, ['scripts/probe-suzanne-contacts.mjs'], { stdio: 'pipe' });
});

test('Suzanne rotation uses repeated vector reduction per solver step and leaves old saves alone', () => {
  const source = compose('scene3d-suzanne1');
  const plane = source.entities.find(e=>e.id==='native-suzanne-airplane-body');
  const probe = tagged => {
    const entity = structuredClone(plane);
    if (!tagged) entity.tags = ['suzanne-airframe'];
    entity.physics.angularVelocity = [60,80,0];
    const runtime = new AgentWorldRuntime({schema:'graphysx.agent-world/v2',id:'spin',label:'Spin',
      environment:{physics:{gravity:[0,0,0]}},entities:[entity]});
    const api = createAgentWorldApi(runtime);
    try {
      api.pause(false);
      runtime.update(1/30);
      return api.query({ids:[plane.id]})[0].physics.angularVelocity;
    } finally {runtime.dispose();}
  };
  const old = probe(false), current = probe(true);
  assert.ok(Math.hypot(...old)>99);
  // Four reductions take 100 rad/s below 45 degrees per 60 Hz step.
  for (let i=0;i<3;i++) assert.ok(Math.abs(current[i]-old[i]*.8**4)<.003);
});

test('principal inertia survives reloading and can be cleared on an existing ball', () => {
  const scene = compose('scene3d-suzanne1');
  const subject = scene.rules.subjectId;
  const expected = scene.entities.find(entity => entity.id === subject).physics.principalInertia;
  const runtime = new AgentWorldRuntime(scene), api = createAgentWorldApi(runtime);
  const read = () => api.exportDocument().entities.find(entity => entity.id === subject).physics;
  try {
    assert.deepEqual(read().principalInertia, expected);
    for (const invalid of [[.01, .01], [.01, 0, .01], [1e13, .01, .01]]) {
      const broken = structuredClone(scene);
      broken.entities.find(entity => entity.id === subject).physics.principalInertia = invalid;
      assert.throws(() => validateStoredSceneDefinition(broken), /principalInertia/);
      assert.equal(api.update(subject, { physics: { principalInertia: invalid } }).ok, false);
      assert.deepEqual(read().principalInertia, expected);
    }
    assert.ok(api.update(subject, { physics: { principalInertia: null } }).ok);
    const saved = api.exportDocument();
    const earlier = new AgentWorldRuntime(saved);
    try {
      assert.equal(read().principalInertia, undefined);
      assert.equal(createAgentWorldApi(earlier).exportDocument().entities.find(entity => entity.id === subject).physics.principalInertia, undefined);
    } finally { earlier.dispose(); }
  } finally { runtime.dispose(); }
});

test('the saved Scene3D torque player can jump only from ground', () => {
  const { entities, rules } = compose('scene3d-suzanne1');
  const player = entities.find(entity => entity.id === rules.subjectId);
  const checkJump = (material, driveMode) => {
    const { arrowId: _arrow, ...steering } = player.steering;
    const physics = driveMode === 'force'
      ? { mode: 'dynamic', mass: 1.7, material: 'ball', friction: .55, restitution: .5 }
      : player.physics;
    const runtime = new AgentWorldRuntime({
      schema: 'graphysx.agent-world/v2', id: 'suzanne-jump-proof', label: 'Suzanne jump',
      environment: { ground: { visible: false } },
      rules: { schema: 'graphysx.agent-rules/v1', subjectId: player.id, completion: 'manual',
        presentation: { ...rules.presentation, lastLapTrace: false } },
      entities: [
        { ...player, physics, steering: { ...steering, driveMode }, transform: { position: [0, 3, 0] } },
        { id: 'surface', type: 'box', transform: { position: [0, -.5, 0] },
          geometry: { width: 10, height: 1, depth: 10 }, physics: { mode: 'static', material } },
      ],
    });
    const api = createAgentWorldApi(runtime);
    const readVelocity = () => api.query({ ids: [player.id] })[0].physics.linearVelocity[1];
    try {
      api.pause(true);
      assert.ok(api.steer(player.id, { jump: 1 }).ok);
      const air = readVelocity();
      assert.ok(api.step(4).ok);
      assert.ok(Math.abs(readVelocity()) < .2, 'the player settled on the surface');
      assert.ok(api.steer(player.id, { jump: 1 }).ok);
      const surface = readVelocity();
      assert.ok(api.step(1 / 60).ok);
      assert.ok(api.steer(player.id, { jump: 1 }).ok);
      return { air, surface, followUp: readVelocity() };
    } finally {
      runtime.dispose();
    }
  };
  const ground = checkJump('ground', 'torque');
  assert.equal(ground.air, 0);
  assert.ok(Math.abs(ground.surface - player.steering.jumpImpulse) < .2);
  assert.ok(ground.followUp < ground.surface, 'no second impulse while ascending');
  const wall = checkJump('wall', 'torque');
  assert.equal(wall.air, 0);
  assert.ok(Math.abs(wall.surface) < .2, 'a wall contact does not rearm the jump');
  const earlierSave = checkJump('ground', 'force');
  assert.ok(earlierSave.air > 0 && earlierSave.surface > 0, 'earlier force-driven documents keep their stored behavior: ' + JSON.stringify(earlierSave));
});

test('both Suzanne games compose the recovered StockRoom flight as editable entities', () => {
  const audit = JSON.parse(execFileSync(process.execPath, ['scripts/vendor-suzanne-airplane.mjs', '--check'], { encoding: 'utf8' }));
  assert.equal(audit.points, 7);
  assert.equal(audit.nativeSpeed, 5);
  assert.deepEqual(audit.changedPoint, { number: 7, ballZ2015: [5, 10, 0], stockRoom: [30, 10, 0] });
  const points = [[40, 15, 70], [45, -5, 60], [60, -5, 50], [60, 0, 40], [40, 5, 20], [20, 10, 10], [30, 10, 0]]
    .map(([x, y, z]) => [(x - 20) * 2.4, y * 2.4, (z - 20) * 2.4]);
  for (const profile of source.profiles) {
    const entities = compose(profile.id).entities.filter(entity => entity.tags.includes('suzanne-source-flight'));
    if (profile.kind !== 'collection') {
      assert.deepEqual(entities, []);
      continue;
    }
    const byId = id => entities.find(entity => entity.id === 'native-suzanne-airplane-' + id);
    const carrier = byId('carrier');
    const path = byId('path');
    const plane = entities.find(entity => entity.id === 'native-suzanne-airplane');
    assert.equal(plane.asset.id, 'archive-xml-airplane-lp');
    assert.equal(plane.parentId, carrier.id);
    assert.equal(plane.physics?.mode ?? 'none', 'none');
    assert.deepEqual(plane.transform.scale, [2.4, 2.4, 2.4]);
    assert.deepEqual(plane.transform.rotationDegrees, [0, 180, 0]);
    assert.deepEqual(path.path, { points, closed: true, tension: .5 });
    assert.equal(path.visible, false);
    assert.deepEqual(carrier.transform.position, points[0]);
    assert.deepEqual(carrier.behaviors[0], {
      id: 'native-suzanne-airplane-flight', type: 'follow-spline', splineId: path.id,
      speed: 12, loop: true, orientToPath: true, lookAheadNodes: .1,
    });
    const segments = entities.filter(entity => entity.parentId === byId('guide').id);
    assert.equal(segments.length, points.length - 1);
    for (let i = 0; i < segments.length; i++) {
      const segment = byId('guide-' + (i + 1));
      const rotation = new Euler(...segment.transform.rotationDegrees.map(deg => deg * Math.PI / 180));
      const half = new Vector3(0, segment.geometry.height / 2, 0).applyEuler(rotation);
      const center = new Vector3(...segment.transform.position);
      const start = center.clone().sub(half);
      const end = center.clone().add(half);
      assert.ok(start.distanceTo(new Vector3(...points[i])) < 1e-8, JSON.stringify({ start, goal: points[i], transform: segment.transform }));
      assert.ok(end.distanceTo(new Vector3(...points[i + 1])) < 1e-8, JSON.stringify({ end, goal: points[i + 1], transform: segment.transform }));
      assert.equal(segment.material.color, '#ffff00');
      assert.equal(segment.physics?.mode ?? 'none', 'none');
    }
  }
});

test('saved followers without chord pacing keep the arc-length loop across a fresh load', () => {
  const scene = compose('scene3d-suzanne1');
  const spline = scene.entities.find(entity => entity.id === 'native-suzanne-airplane-path');
  const carrier = scene.entities.find(entity => entity.id === 'native-suzanne-airplane-carrier');
  const phase = .99;
  const known = new CatmullRomCurve3(spline.path.points.map(point => new Vector3(...point)), true, 'catmullrom', .5);
  const { lookAheadNodes, ...legacyBehavior } = carrier.behaviors[0];
  assert.equal(lookAheadNodes, .1);
  const flight = {
    schema: 'graphysx.agent-world/v2', id: 'flight-contract', label: 'Flight contract',
    entities: [spline, { ...carrier, behaviors: [{ ...legacyBehavior, phase }] }],
  };
  const runtime = new AgentWorldRuntime(flight);
  const api = createAgentWorldApi(runtime);
  const length = known.getLength();
  const duration = 2 * (1 - phase) * length / carrier.behaviors[0].speed;
  const position = () => runtime.getEntityObject(carrier.id).getWorldPosition(new Vector3());
  const verifyAt = fraction => assert.ok(position().distanceTo(known.getPointAt(fraction)) < 1e-6);
  try {
    api.pause(true);
    verifyAt(phase);
    runtime.update(1 / 20);
    verifyAt(phase);
    assert.ok(api.step(duration).ok);
    verifyAt(1 - phase);
    const carrierObject = runtime.getEntityObject(carrier.id);
    const tangent = known.getPointAt(1 - phase + .002).sub(position()).normalize();
    assert.ok(carrierObject.getWorldDirection(new Vector3()).dot(tangent) > .99999);
    const saved = api.exportDocument();
    assert.doesNotThrow(() => validateStoredSceneDefinition(saved));
    assert.ok(api.load(saved).ok);
    verifyAt(phase);
  } finally {
    runtime.dispose();
  }
});

test("the World1 TVM composition keeps all five loaded poses independent of the Web ride", async () => {
  const evidence = JSON.parse(await fs.readFile("scripts/fixtures/world1-suzanne-room.json", "utf8"));
  const view = buildWorld1TvmAssembly();
  const models = view.entities.filter(entity => entity.type === "model");
  assert.equal(models.length, 5);
  assert.equal(view.rules, undefined);
  for (const entity of models) {
    const pose = evidence.tvm.find(item => item.file === entity.label);
    assert.deepEqual(pose.position, [0, 0, 0]);
    assert.deepEqual(pose.rotation, [0, 0, 0]);
    assert.deepEqual(pose.scale, [1, 1, 1]);
    const center = pose.bounds.map(([min,max], axis) => (min+max)/2 * (axis === 2 ? -1 : 1));
    assert.ok(new Vector3(...center).distanceTo(new Vector3(...entity.transform.position)) < .00001);
    assert.equal(entity.behaviors, undefined);
    assert.equal(entity.physics, undefined);
  }
  assert.equal(models.reduce((sum, entity) => sum + evidence.tvm.find(t => t.file === entity.label).triangles, 0), 528);
});

test('Suzanne2 uses the V1_3 reader mass and its original static trees', async () => {
  const evidence = JSON.parse(await fs.readFile('scripts/fixtures/world1-suzanne-room.json', 'utf8'));
  const scene = compose('scene3d-suzanne2');
  const entity = id => scene.entities.find(item => item.id === 'suzanne2-' + id);
  const gate = entity('boned-gate');
  assert.equal(evidence.loader.xmlMass, 1);
  assert.equal(evidence.loader.loadedMass, 0);
  assert.equal(evidence.loader.upperCaseControlMass, 1);
  assert.equal(evidence.loader.airplaneMass, 0);
  for (const object of [gate, entity('airplane')]) {
    assert.equal(object.physics.mode, 'static');
    assert.equal(object.physics.collider, 'trimesh');
    assert.ok(!object.behaviors?.length);
  }
  assert.deepEqual(gate.transform.position, [-48,12,-12]);
  assert.equal(entity('floor').geometry.height, 2 * 2.4);
  assert.equal(entity('floor').transform.position[1], -1.05 * 2.4);
  assert.ok(evidence.newton.staticSamples.every(([,x,y,z]) => x === 0 && y === 5 && z === 15));
  assert.ok(evidence.newton.controlSamples.at(-1)[2] < 0);
});

test('the StockRoom follower matches TV3D positions and heading through the loop and uses edited nodes', () => {
  const scene = compose('scene3d-suzanne2');
  const spline = scene.entities.find(entity => entity.id === 'native-suzanne-airplane-path');
  const carrier = scene.entities.find(entity => entity.id === 'native-suzanne-airplane-carrier');
  const document = { schema: 'graphysx.agent-world/v2', id: 'tv3d-flight-contract', label: 'TV3D flight contract', entities: [spline, carrier] };
  const runtime = new AgentWorldRuntime(document);
  const api = createAgentWorldApi(runtime);
  const object = () => runtime.getEntityObject(carrier.id);
  const location = () => object().getWorldPosition(new Vector3());
  const scenePoint = ([x, y, z]) => new Vector3((x - 20) * 2.4, y * 2.4, (z - 20) * 2.4);
  const curve = new CatmullRomCurve3(spline.path.points.map(point => new Vector3(...point)), true, 'catmullrom', .5);
  for (const sample of tv3dFlight.splineSamples) {
    assert.ok(curve.getPoint(sample.node / spline.path.points.length).distanceTo(scenePoint(sample.position)) < .00002);
  }
  const verifySamples = samples => {
    for (const sample of samples) {
      const step = api.step(sample.seconds - runtime.getElapsedSeconds());
      assert.equal(step.ok, true);
      assert.ok(Math.abs(step.value - sample.seconds) < 1e-8);
      assert.ok(location().distanceTo(scenePoint(sample.position)) < .15, `Native position at ${sample.seconds}s`);
    }
  };
  try {
    api.pause(true);
    assert.ok(object().getWorldDirection(new Vector3()).dot(new Vector3(...tv3dFlight.orientation.initialForward)) > .99999);
    const samples = [...tv3dFlight.render.positionSamples, tv3dFlight.render.seventhPoint]
      .sort((a, b) => a.seconds - b.seconds);
    verifySamples(samples);
    const saved = api.exportDocument();
    assert.doesNotThrow(() => validateStoredSceneDefinition(saved));
    const invalid = structuredClone(saved);
    invalid.entities.find(entity => entity.id === carrier.id).behaviors[0].lookAheadNodes = 0;
    assert.throws(() => validateStoredSceneDefinition(invalid), /lookAheadNodes/);
    assert.ok(api.load(saved).ok);
    api.pause(true);
    for (const sample of tv3dFlight.orientation.samples) {
      verifySamples([sample]);
      assert.ok(object().getWorldDirection(new Vector3()).dot(new Vector3(...sample.forward)) > .9999);
    }
    const beforeEdit = location();
    const translated = spline.path.points.map(([x, y, z]) => [x + 10, y, z]);
    assert.ok(api.update(spline.id, { path: { ...spline.path, points: translated } }).ok);
    api.pause(false);
    runtime.update(0);
    assert.ok(location().distanceTo(beforeEdit.add(new Vector3(10, 0, 0))) < 1e-6);
  } finally {
    runtime.dispose();
  }
});

test('Suzanne last-lap line takes every hundredth active update and replaces only on a valid lap', () => {
  const document = {
    schema: 'graphysx.agent-world/v2',
    id: 'trace-contract',
    label: 'Trace contract',
    environment: { physics: { gravity: [0, 0, 0] } },
    entities: [
      { id: 'ball', type: 'sphere', physics: { mode: 'dynamic' }, transform: { position: [10, 3, 0] } },
      { id: 'half', type: 'box', physics: { mode: 'trigger' }, transform: { position: [-4, 3, 0] } },
      { id: 'finish', type: 'box', physics: { mode: 'trigger' }, transform: { position: [4, 3, 0] } },
    ],
    rules: {
      schema: 'graphysx.agent-rules/v1',
      subjectId: 'ball',
      checkpoints: [{ triggerId: 'half' }],
      finish: { triggerId: 'finish' },
      completion: 'manual',
      // Save from before the port, without the optional setting.
      presentation: { sourceId: 'scene3d-suzanne1' },
    },
  };
  const runtime = new AgentWorldRuntime(document);
  const api = createAgentWorldApi(runtime);
  const line = () => runtime.group.getObjectByName('LastLapTrace');
  const endpoints = stroke => Array.from(stroke.geometry.getAttribute('instanceStart').data.array);
  const status = () => api.rules.status().lastLapTrace;
  const at = (position, updates) => {
    assert.equal(runtime.applyHostPoses([{ id: 'ball', position, quaternion: [0, 0, 0, 1] }]), 1);
    for (let i = 0; i < updates; i++) assert.ok(api.step().ok);
  };
  const finish = [4, 3, 0], halfway = [-4, 3, 0], a = [20, 3, 0], b = [0, 3, 20], c = [-20, 3, 0];

  try {
    api.pause(true);
    runtime.setLapTraceVisible(true);
    const authored = api.exportDocument();
    assert.equal(authored.rules.presentation.lastLapTrace, undefined);
    assert.deepEqual(status(), { lap: 0, samples: 0, visible: false });
    at(finish, 1);
    assert.equal(api.rules.status().lap, 0);
    at(a, 99); // first sample at update 100
    for (let i = 0; i < 100; i++) runtime.update(1 / 60); // ordinary paused frames
    at(halfway, 1);
    at(b, 98);
    assert.equal(line(), undefined);
    at(finish, 1); // the 200th sample is included in the completed lap
    const first = line();
    assert.deepEqual(status(), { lap: 1, samples: 2, visible: true });
    assert.equal(first.material.color.getHex(), 0xffff00);
    assert.deepEqual(endpoints(first), [...a, ...finish]);
    assert.deepEqual(api.exportDocument(), authored);

    let disposedGeometry = false, disposedMaterial = false, disposedOutline = false;
    first.geometry.addEventListener('dispose', () => { disposedGeometry = true; });
    first.material.addEventListener('dispose', () => { disposedMaterial = true; });
    first.children[0].material.addEventListener('dispose', () => { disposedOutline = true; });
    runtime.setLapTraceVisible(false);
    assert.equal(first.visible, false);
    runtime.setLapTraceVisible(true);
    at(a, 100);
    at(halfway, 1);
    at(b, 50);
    assert.equal(line(), first, 'An in-progress lap keeps the previous one visible');
    at(finish, 1);
    assert.deepEqual(status(), { lap: 2, samples: 1, visible: false });
    assert.equal(line(), undefined, 'A short last lap replaces the earlier trace too');
    assert.ok(disposedGeometry && disposedMaterial && disposedOutline);

    at(c, 48); // the cadence continues through the preceding lap boundary
    at(halfway, 1);
    at(b, 98);
    at(finish, 1);
    assert.deepEqual(status(), { lap: 3, samples: 2, visible: true });
    assert.deepEqual(endpoints(line()), [...c, ...finish]);
    assert.ok(api.rules.reset().ok);
    assert.deepEqual(status(), { lap: 0, samples: 0, visible: false });
    assert.equal(line(), undefined);

    const disabled = structuredClone(authored);
    disabled.rules.presentation.lastLapTrace = false;
    assert.ok(api.load(disabled).ok);
    assert.equal(status(), undefined, 'An explicit choice wins over the old-save default');
    at(halfway, 1);
    at(finish, 1);
    assert.equal(api.rules.status().lap, 1);
    assert.equal(line(), undefined);
  } finally {
    runtime.dispose();
  }
});
test('continuous C# profiles keep the finite modern lap counter as hidden editable evidence',()=>{
 for(const id of ['arduino-level1','arduino-level2']){const d=compose(id);assert.equal(d.rules.completion,'manual');assert.equal(d.entities.find(e=>e.id==='ballz-lap-display').visible,false);assert.ok(d.entities.some(e=>e.id==='ballz-lap-digit-1'));assert.equal(d.entities.some(e=>e.tags?.includes('countdown')),false);}
});
test('Unity keeps its source finish scale and complete quaternion-derived rotation and countdown data',()=>{
 const d=compose('unity-ballz18'),f=d.entities.find(e=>e.id==='ballz18-finish');
 assert.deepEqual(f.transform.position,unity.source.finish.position);assert.deepEqual(f.transform.scale,unity.source.finish.scale);assert.equal(f.transform.rotationDegrees.length,3);
 assert.deepEqual(d.rules.presentation.camera.position,source.unityCamera.position);assert.deepEqual(d.rules.presentation.countdown,{delaySeconds:.5,intervalSeconds:1,audioEntityId:'ballz18-audio'});
});
test('pure ASCII parsing retains unknown-symbol rejection without constructing a persistent library',()=>{
 const level=parseLevelAscii({id:'isolated-source',label:'Isolated',rows:['#####','#SoF#','#####'],cellSize:2.4});assert.equal(level.id,'isolated-source');
 assert.throws(()=>parseLevelAscii({id:'bad',label:'Bad',rows:['?S']}));
});

test('cold loading overlapping scenery preserves pickups until the declared player actually crosses',()=>{
 const d={schema:'graphysx.agent-world/v2',id:'cold-overlap',label:'Cold overlap',environment:{physics:{gravity:[0,0,0]}},entities:[
  {id:'ball',type:'sphere',transform:{position:[-10,0,0]},physics:{mode:'dynamic'}},
  {id:'crate',type:'box',physics:{mode:'dynamic'}},
  {id:'ring',type:'sphere',physics:{mode:'trigger'},interactions:[{id:'take',type:'toggle-visibility',targetIds:['ring']}]}
 ],rules:{schema:'graphysx.agent-rules/v1',subjectId:'ball',completion:'collectibles',collectibles:{triggerIds:['ring'],targetCount:1}}};
 const runtime=new AgentWorldRuntime(d),api=createAgentWorldApi(runtime);
 try{assert.equal(api.query({ids:['ring']})[0].visible,true);api.pause(true);assert.deepEqual(api.exportDocument().entities.find(e=>e.id==='ring').visible,true);api.step(.01);assert.equal(api.query({ids:['ring']})[0].visible,true);assert.equal(api.rules.status().collected.length,0);assert.ok(api.update('ball',{transform:{position:[0,0,0]}}).ok);api.step(.01);assert.equal(api.query({ids:['ring']})[0].visible,false);assert.equal(api.rules.status().phase,'complete');}finally{runtime.dispose();}
});
