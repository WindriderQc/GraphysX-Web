import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Matrix4, Vector3 } from 'three';
import { importBrowserModule } from './support/import-browser-module.mjs';
import { assertRulesDefinition } from '../server/scene-document.mjs';
import { nativeGameplayEvidence, nativeGameplayEvidenceV3, nativeGameplayEvidenceV4, nativeGameplayEvidenceV5 } from '../scripts/vendor-native-gameplay.mjs';
import { productAssetManifest } from '../scripts/product-assets.mjs';

const { armRun, advanceRun } = await importBrowserModule(new URL('../src/agent-world-rules.ts', import.meta.url));
const { resolveAgentWorldFormula, evaluateFormulaHeight, AgentWorldFormulaField } = await importBrowserModule(new URL('../src/agent-world-formula.ts', import.meta.url));
const { presentationHud } = await importBrowserModule(new URL('../src/game-presentation.ts', import.meta.url));
const { advanceNativeBallThrottle, NATIVE_BALL_MAX_TORQUE } = await importBrowserModule(new URL('../src/native-ball-mouse-drive.ts', import.meta.url));
const ids = new Set(['ball', 'half', 'finish', 'ring1', 'ring2', 'ring3']);
const snapshot = (nowSeconds = 0, hidden = []) => ({ nowSeconds, entities: ['ring1','ring2','ring3'].map(id => ({ id, tags: ['collectible'], visible: !hidden.includes(id) })) });
const rules = () => ({ schema:'graphysx.agent-rules/v1', subjectId:'ball', checkpoints:[{triggerId:'half'}], finish:{triggerId:'finish'}, collectibles:{tag:'collectible',requiredToFinish:false}, laps:3 });
let seq = 0;
const enter = (id, atSeconds, entityId = 'ball') => ({ sequence:++seq, type:'trigger.enter', atSeconds, entityIds:[id,entityId], data:{triggerId:id,entityId} });
const step = (status, r, events, time, hidden = [], dropped = false) => advanceRun(status,r,{events,sequence:seq,dropped},snapshot(time,hidden));

test('native pickup goal ends at any two rings without fabricating laps', () => {
  const r={...rules(),completion:'collectibles',collectibles:{tag:'collectible',targetCount:2,requiredToFinish:false}};
  let s=armRun(r,snapshot(),0);
  s=step(s,r,[enter('finish',1)],1); assert.equal(s.lap,0);
  s=step(s,r,[enter('half',2),enter('finish',3)],3); assert.equal(s.lap,1); assert.equal(s.phase,'running');
  s=step(s,r,[enter('ring3',4)],4); assert.equal(s.phase,'running');
  s=step(s,r,[enter('ring3',5),enter('ring1',6)],6); assert.equal(s.phase,'complete'); assert.equal(s.lap,1); assert.deepEqual(s.collected,['ring3','ring1']);
});

test('a cold document with two consumed rings completes without making them reappear', () => {
  const r={...rules(),completion:'collectibles',collectibles:{tag:'collectible',targetCount:2}};
  const s=step(armRun(r,snapshot(10,['ring1','ring2']),0),r,[],10,['ring1','ring2']);
  assert.equal(s.phase,'complete'); assert.equal(s.lap,0);
});

test('manual sessions count ordered laps indefinitely, including beyond the old three-lap target', () => {
  const r={...rules(),completion:'manual',presentation:{hud:{fields:['time','last-lap'],clock:'lap'}}};
  let s=armRun(r,snapshot(),0);
  for(let lap=0;lap<5;lap++) { s=step(s,r,[enter('finish',lap*10+1)],lap*10+1); assert.equal(s.lap,lap); s=step(s,r,[enter('half',lap*10+2),enter('finish',lap*10+8)],lap*10+8); }
  assert.equal(s.phase,'running'); assert.equal(s.lap,5); assert.equal(s.lastLap.seconds,10);
  s=step(s,r,[],50); assert.match(presentationHud(r.presentation,s)[0],/2,00 s/);
});

test('lap scoring preserves explicit units, current score and best score without Infinity', () => {
  for(const unit of ['seconds','milliseconds']) {
    const r={...rules(),completion:'manual',scoring:{mode:'collectibles-per-lap-time',timeUnit:unit,scale:1e8}};
    let s=armRun(r,snapshot(),0);
    s=step(s,r,[enter('ring1',1),enter('half',2),enter('finish',10)],10);
    assert.equal(s.lastLap.score,unit==='seconds'?1e7:1e4);
    const best=s.bestLapScore;
    s=step(s,r,[enter('half',12),enter('finish',30)],30); assert.equal(s.bestLapScore,best); assert.equal(s.lastLap.score,best/2);
    s=step(s,r,[enter('half',30),enter('finish',30)],30); assert.equal(s.lastLap.score,0); assert.ok(Number.isFinite(s.bestLapScore));
  }
});

test('ArduinoGUI scores cumulative ring percentage over integer engine milliseconds', () => {
  const r = { ...rules(), completion: 'manual', scoring: { mode: 'collectible-percent-per-lap-time', timeUnit: 'milliseconds', scale: 1e8 } };
  let status = armRun(r, snapshot(.0008), 0);
  const percent = Math.fround(Math.fround(1 / 3) * 100);
  status = step(status, r, [enter('ring1', .2), enter('half', 1), enter('finish', 3.9099)], 3.9099);
  assert.equal(status.lastLap.score, percent / 3909 * 1e8);
  status = step(status, r, [enter('half', 4), enter('finish', 9.7831)], 9.7831);
  assert.equal(status.lastLap.score, percent / (9783 - 3909) * 1e8);
  assert.equal(status.bestLapScore, Math.fround(percent / 3909 * 1e8));
});

test('default challenges keep their original goal semantics and run shape', () => {
  const r=rules(); let s=armRun(r,snapshot(),0);
  for(let lap=0;lap<3;lap++) s=step(s,r,[enter('half',lap*10+1),enter('finish',lap*10+2)],lap*10+2);
  assert.equal(s.phase,'complete'); assert.equal(s.lap,3);
  assert.equal('lastLap' in s,false); assert.equal('bestLapScore' in s,false);
  assert.equal('layout' in resolveAgentWorldFormula({}),false);
});

test('native HUD reads authoritative counters and retains the unfinished Speed field honestly', () => {
  const p={hud:{fields:['time','score','lap','speed'],speed:'placeholder'}};
  const s={...armRun(rules(),snapshot(),0),elapsedSeconds:12.25,collected:['ring1'],lap:2};
  assert.deepEqual(presentationHud(p,s),['Time : 12,25 s','Score : 1','Lap : 2','Speed : —']);
  assert.equal(presentationHud({hud:{fields:['speed'],speed:'velocity'}},s,3.5)[0],'Speed : 3.50 u/s');
});

test('saved camera, HUD, completion and scoring reject malformed nested data', () => {
  const r={...rules(),completion:'manual',scoring:{mode:'collectibles-per-lap-time',timeUnit:'seconds',scale:1e8},presentation:{sourceId:'unity-ballz18',hud:{fields:['time','last-lap'],clock:'lap'},camera:{mode:'fixed',position:[1,2,3],target:[0,0,0],fov:60}}};
  assert.doesNotThrow(()=>assertRulesDefinition(r,ids));
  for(const patch of [
    {completion:'forever'}, {scoring:{...r.scoring,timeUnit:'ticks'}}, {scoring:{...r.scoring,scale:Infinity}},
    {presentation:{...r.presentation,execute:'unsafe'}},
    {presentation:{countdown:{delaySeconds:Infinity,intervalSeconds:1}}},{presentation:{countdown:{delaySeconds:.5,intervalSeconds:0}}},{presentation:{countdown:{delaySeconds:.5,intervalSeconds:1,audioEntityId:'missing'}}},
    ...[{position:[NaN,1,2]},{position:[10001,0,0]},{fov:121},{smoothing:-1},{mode:'magic'},{target:[0,0]}].map(p=>({presentation:{...r.presentation,camera:{...r.presentation.camera,...p}}})),
    {presentation:{hud:{fields:['time','time']}}},{presentation:{hud:{fields:['time'],clock:'ticks'}}}
  ]) assert.throws(()=>assertRulesDefinition({...r,...patch},ids));
  assert.doesNotThrow(()=>assertRulesDefinition({schema:r.schema,completion:'manual',presentation:{camera:{mode:'fixed',position:[0,1,2],target:[0,0,0]}}},new Set()));
});

test('the stored lap trace setting only accepts a boolean and needs a single subject and finish when enabled', () => {
  const r = { ...rules(), presentation: { lastLapTrace: true } };
  assert.doesNotThrow(() => assertRulesDefinition(r, ids));
  for (const patch of [
    { presentation: { lastLapTrace: 'yes' } },
    { subjectId: undefined },
    { finish: undefined },
    { subjects: [{ id: 'ball' }] },
  ]) assert.throws(() => assertRulesDefinition({ ...r, ...patch }, ids), /lap trace/i);
  assert.doesNotThrow(() => assertRulesDefinition({ ...r, presentation: { lastLapTrace: false } }, ids));
});

test('native molecule grid uses raw integer-domain equations and stores X without applying it', () => {
  const c=resolveAgentWorldFormula({layout:'native-grid',a:2,b:1,c:10,xOffset:10,lanes:100,perLane:100,moleculeSize:.9});
  assert.equal(evaluateFormulaHeight(c,2),20); assert.equal(evaluateFormulaHeight({...c,xOffset:-10},2),20);
  assert.equal(evaluateFormulaHeight(c,49),4861);
  assert.equal(evaluateFormulaHeight(resolveAgentWorldFormula({a:2,b:1,c:5}),49),7.4);
  assert.equal(evaluateFormulaHeight(resolveAgentWorldFormula({layout:'native-grid',expression:'x^2',xOffset:4}),3),9);
  assert.throws(()=>resolveAgentWorldFormula({layout:'unknown'}));
  const field=new AgentWorldFormulaField({...c,a:0,b:0,c:0});
  const mesh=field.object.children[0],matrix=new Matrix4(),position=new Vector3();
  assert.equal(mesh.count,10000); mesh.getMatrixAt(0,matrix); position.setFromMatrixPosition(matrix); assert.deepEqual(position.toArray(),[-50,0,0]);
  mesh.getMatrixAt(9999,matrix); position.setFromMatrixPosition(matrix); assert.deepEqual(position.toArray(),[49,0,148.5]);
  field.dispose();
});

test('all eight profiles pin the actual source bytes and the Unity camera has no attached follow script', async () => {
  const evidence=await nativeGameplayEvidence();
  assert.equal(evidence.profiles.length,8); assert.equal(evidence.sources.length,33); assert.equal(evidence.unityCamera.followScriptAttached,false); assert.equal(evidence.unityCamera.fov,60);
  assert.equal(evidence.findings.find(f=>f.id==='race-options').state,'todo-only');
  const trace = evidence.findings.find(f => f.id === 'scene3d-last-lap-trace');
  assert.equal(trace.sampleEveryUpdates, 100);
  assert.equal(trace.color, '#ffff00');
  assert.equal(trace.sources.filter(file => file.endsWith('/Spline3D.cpp')).length, 2);
  const published=JSON.parse(await fs.readFile(new URL('../public/assets/ports/native-gameplay-v2.json',import.meta.url)));
  assert.deepEqual(published,evidence);
});

test('the release publishes the original evidence bytes and claims both manifest URLs', async () => {
  const original = await fs.readFile(new URL('../public/assets/ports/native-gameplay-v1.json', import.meta.url), 'utf8');
  const sha = createHash('sha256').update(original.replace(/\r\n/g, '\n')).digest('hex');
  assert.equal(sha, 'fcc88fe45ebf3448ba3c973d8bfeae70744b9b377225c095fad1a4d01ec81683');
  const { files } = await productAssetManifest();
  assert.ok(files.includes('/assets/ports/native-gameplay-v1.json'));
  assert.ok(files.includes('/assets/ports/native-gameplay-v2.json'));
  const current = await nativeGameplayEvidenceV3();
  assert.deepEqual(JSON.parse(await fs.readFile(new URL('../public/assets/ports/native-gameplay-v3.json', import.meta.url))), current);
  assert.equal(current.arduino.flame.frames.length, 50);
  assert.ok(files.includes('/assets/ports/native-gameplay-v3.json'));
  assert.ok(files.includes(current.arduino.flame.atlas.url));
  const effects = await nativeGameplayEvidenceV4();
  assert.deepEqual(JSON.parse(await fs.readFile(new URL('../public/assets/ports/native-gameplay-v4.json', import.meta.url))), effects);
  assert.equal(effects.arduinoEffects.texture.sha256, 'c3360ec03465f328992c491a13fab8aa141b54ffcf129256ec9511ef53143bc2');
  assert.deepEqual(effects.arduinoEffects.gravity, [0, -.5, 0]);
  assert.ok(files.includes('/assets/ports/native-gameplay-v4.json'));
  assert.ok(files.includes(effects.arduinoEffects.texture.png.url));
  const movement = await nativeGameplayEvidenceV5();
  assert.deepEqual(JSON.parse(await fs.readFile(new URL('../public/assets/ports/native-gameplay-v5.json', import.meta.url))), movement);
  assert.deepEqual(movement.arduinoHumanMotion.turn, {turnEveryTicks:21,maxTurnDegrees:40,physicsHz:60});
  assert.ok(files.includes('/assets/ports/native-gameplay-v5.json'));
});

test('the release claims each byte-identical ArduinoGUI material map', async () => {
  const url = '/assets/ports/arduino-native/materials-v1.json';
  const materials = JSON.parse(await fs.readFile(new URL('../public' + url, import.meta.url)));
  const { files } = await productAssetManifest();
  assert.equal(materials.revision, 'e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d');
  assert.equal(materials.media.length, 8);
  assert.ok(files.includes(url));
  for (const map of materials.media) {
    assert.ok(files.includes(map.url), map.url);
    const bytes = await fs.readFile(new URL('../public' + map.url, import.meta.url));
    assert.equal(bytes.length, map.bytes, map.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), map.sha256, map.path);
  }
});

test('the archived ArduinoGUI throttle takes ten reference ticks to reach and leave full torque', async () => {
  const url = '/assets/ports/arduino-native/controls-v1.json';
  const controls = JSON.parse(await fs.readFile(new URL('../public' + url, import.meta.url)));
  const { files } = await productAssetManifest();
  assert.ok(files.includes(url));
  assert.equal(controls.game.throttle.maxTorque, NATIVE_BALL_MAX_TORQUE);
  const { stepPerUpdate, maxTorque } = controls.game.throttle;
  const delta = 1 / controls.web.referenceUpdatesPerSecond;
  let throttle = 0;
  for (const held of [true, false]) {
    for (let tick = 1; tick <= 10; tick++) {
      throttle = advanceNativeBallThrottle(throttle, held, delta);
      const expected = held ? tick * stepPerUpdate : maxTorque - tick * stepPerUpdate;
      assert.ok(Math.abs(throttle * maxTorque - expected) < 1e-12);
    }
  }
  assert.equal(advanceNativeBallThrottle(0, false, delta), 0);
  assert.equal(advanceNativeBallThrottle(1, true, delta), 1);
});
