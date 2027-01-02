import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {build} from 'vite';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const result=await build({configFile:false,logLevel:'silent',build:{write:false,minify:false,lib:{entry:{lab:path.resolve('src/input-device-lab.ts'),input:path.resolve('src/device-lab-input.ts'),scene:path.resolve('src/device-lab-scene.ts')},formats:['es']}}});
const chunks=(Array.isArray(result)?result:[result]).flatMap(r=>r.output),load=async name=>await import('data:text/javascript;base64,'+Buffer.from(chunks.find(c=>c.type==='chunk'&&c.name===name).code).toString('base64'));
const {InputDeviceLab}=await load('lab'),{labInput}=await load('input'),{buildDeviceBench,deviceBenchCommands}=await load('scene');
const tx=lab=>lab.getState().log.find(e=>e.direction==='TX')?.hex;
test('PhysX Robot drives the A5 test output and the sonar servo, then recenters after a sweep', () => {
  const lab = new InputDeviceLab();
  assert.equal(lab.getState().sonarAngle, 90);
  assert.equal(lab.setSonarAngle(30), false);
  lab.setArmed(true);
  lab.setPin(true);
  assert.equal(tx(lab), '10 7F 13 FF');
  assert.equal(lab.getState().log[0].text, 'TEST pin Set-Ok');
  lab.setPin(false);
  assert.equal(tx(lab), '10 7F 13 00');
  assert.equal(lab.getState().log[0].text, '-Ok');
  assert.equal(lab.setSonarAngle(30), true);
  assert.equal(tx(lab), '10 7F 0B 1E');
  assert.equal(lab.getState().log[0].text, 'Sonic Sensor Servo Set-Ok');
  for (const value of [-1, 181, NaN, .5]) assert.equal(lab.setSonarAngle(value), false);
  const pose = id => deviceBenchCommands(lab.getState()).find(c => c.id === id).patch.transform.rotationDegrees;
  assert.deepEqual(pose('lab-sonar'), [0, -60, 0]);
  lab.sendRobot(4);
  const turn = pose('lab-robot');
  lab.sendRobot(6);
  assert.deepEqual(pose('lab-robot'), turn);
  lab.sweepSonar();
  assert.deepEqual(pose('lab-sonar'), [0, 0, 0]);
  lab.setProfile('scene3d');
  assert.equal(lab.setSonarAngle(120), false);
  assert.equal(deviceBenchCommands(lab.getState()).find(c => c.id === 'lab-sonar').patch.visible, false);
});
test('recovered Atmel RTC preserves the firmware boot latch, ping, ASCII alarm edges and tested D/E stubs', () => {
  const lab = new InputDeviceLab();
  lab.setProfile('atmel-rtc');
  assert.equal(lab.getState().rtc.clock, '1800');
  assert.equal(lab.getState().rtc.portP1, 1);
  assert.deepEqual(lab.getState().io, [false, true, true, true, true, true, true, true]);
  lab.identify();
  assert.equal(tx(lab), '50');
  assert.deepEqual(lab.getState().log.slice(0, 1).map(({direction, hex}) => [direction, hex]), [['RX', '54']]);
  assert.equal(lab.programRtcAlarm(7, '2359', '0000', true), true);
  assert.equal(tx(lab), '43 37 32 33 35 39 30 30 30 30 31');
  lab.setTime(23, 58);
  lab.advanceRtc(2);
  assert.equal(lab.getState().rtc.clock, '0000');
  assert.equal(lab.getState().io[7], false);
  lab.testRtcOutput(7, true);
  assert.equal(tx(lab), '44 07');
  assert.equal(lab.getState().io[7], false);
  assert.equal(lab.getState().log[0].direction, 'TX');
  lab.setTime(23, 59);
  assert.equal(lab.getState().io[7], true);
  lab.testRtcOutput(7, false);
  assert.equal(tx(lab), '45 07');
  assert.equal(lab.getState().io[7], true);
  assert.equal(lab.programRtcAlarm(8, '2359', '0000', true), false);
  assert.equal(lab.programRtcAlarm(7, '2460', '0000', true), false);
  lab.setProfile('atmel-cubx');
  assert.ok(lab.getState().io.every(on => !on));
  lab.setProfile('atmel-rtc');
  assert.equal(lab.getState().io[7], true);
  assert.doesNotThrow(() => validateStoredSceneDefinition(buildDeviceBench()));
});
test('the previously published provenance URL retains its immutable bytes and ships in pruned releases',async()=>{const canonical=readFileSync('public/assets/ports/device-lab.json','utf8').replace(/\r\n/g,'\n');assert.equal(createHash('sha256').update(canonical).digest('hex'),'152e6eaef174ad2cfe2720d60c41256f4c33f80c8929acc44905a34ed0f0ee12');assert.ok(readFileSync('src/device-lab-scene.ts','utf8').includes('"/assets/ports/device-lab-v2.json"'));const {files}=await productAssetManifest();assert.ok(files.includes('/assets/ports/device-lab.json'),'The original published provenance must remain reachable after asset pruning');});
test('native source fixtures, recovered RAR member bytes and four image hashes are reproducible and publishable',async()=>{execFileSync(process.execPath,['scripts/vendor-device-lab.mjs','--check'],{stdio:'pipe'});const s=JSON.parse(readFileSync('public/assets/ports/device-lab-v2.json'));assert.equal(s.sourceFiles.length,14);assert.ok(s.sourceFiles.some(p=>p.member==='AtmelCubx/MainCubx.cpp'));const {files}=await productAssetManifest();for(const url of ['/assets/ports/device-lab-v2.json',...s.assets.map(a=>a.url)])assert.ok(files.includes(url),url);assert.ok(s.remaining.length>=4);});
test('all robot variants retain native frame widths, arm gating, STOP and separate identity replies',()=>{const l=new InputDeviceLab();for(const [p,end,reply]of [['physx-robot','','HELLO FROM ARDUINO-Ok'],['scene3d',' 04','HELLO FROM ARDUINO'],['ballz18-comok','','-COMOK--']]){l.setProfile(p);assert.equal(l.sendRobot(8),false);l.identify();assert.equal(tx(l),'10 80 00 00'+end);assert.equal(l.getState().log[0].text,reply);l.setArmed(true);assert.equal(l.sendRobot(4),true);assert.equal(tx(l),'10 04 00 00'+end);l.setPin(true);assert.equal(tx(l),p==='physx-robot'?'10 7F 13 FF':'10 7F 08 01'+end);l.setArmed(false);assert.equal(l.getState().robotCommand,2);assert.equal(l.sendRobot(2),true);assert.equal(tx(l),'10 02 00 00'+end);}assert.equal(l.getState().hardwareAvailable,false);assert.equal(l.getState().transport,'simulation');});
test('sonar produces the two inclusive native angular passes without claiming real distances',()=>{const l=new InputDeviceLab();l.readSonar();assert.equal(tx(l),'10 81 00 00');l.sweepSonar();assert.equal(tx(l),'10 82 00 00');const a=l.getState().radar;assert.equal(a.length,182);assert.deepEqual(a.map(p=>p.angle),[...Array.from({length:91},(_,i)=>i*2),...Array.from({length:91},(_,i)=>180-i*2)]);assert.ok(a.slice(0,91).every(p=>p.pass==='forward'));assert.ok(a.slice(91).every(p=>p.pass==='reverse'));assert.ok(a.every(p=>p.radius>=28&&p.radius<=110));});
test('Atmel keeps raw IO indices, ASCII HHMM frames and validated independent schedule edits',()=>{const l=new InputDeviceLab();l.setProfile('atmel-cubx');for(let i=0;i<8;i++){l.toggleIo(i);assert.equal(tx(l),'44 '+i.toString(16).padStart(2,'0'));l.toggleIo(i);assert.equal(tx(l),'45 '+i.toString(16).padStart(2,'0'));}l.setTime(8,7);assert.equal(tx(l),'53 30 38 30 37');assert.equal(l.setTime(24,0),false);assert.equal(l.setSchedule(3,'2359','0000'),true);l.toggleSchedule(3);assert.equal(tx(l),'43 36 32 33 35 39 30 30 30 30 31');for(const v of ['2460','abcd','123','12:00','2400'])assert.equal(l.setSchedule(0,v,'1200'),false);const before=l.getState().io;for(const i of [-1,8,NaN,.5])l.toggleIo(i);assert.deepEqual(l.getState().io,before);assert.equal(l.sendRobot(8),false);l.identify();assert.equal(l.getState().log[0].direction,'INFO');});
test('MeArm corrects the three stale native assignments, clamps finite angles and emits LED semantics',()=>{const l=new InputDeviceLab();l.setProfile('mearm');for(const [id,value,frame]of [['middle',90,'7A 30 39 30'],['left',-1,'78 30 30 30'],['right',999,'63 31 38 30'],['claw',30.8,'76 30 33 31']]){l.setServo(id,value);assert.equal(tx(l),frame);}const before=l.getState().meArm;l.setServo('claw',NaN);l.setServo('bad',90);assert.deepEqual(l.getState().meArm,before);assert.equal(l.setMeArmStarted(true),false);l.setArmed(true);assert.equal(l.setMeArmStarted(true),true);assert.equal(tx(l),'41');assert.equal(l.getState().log[0].text,'LED high');l.setProfile('scene3d');assert.equal(l.getState().armed,false);assert.equal(l.getState().meArm.started,false);const state=l.getState();state.io[0]=true;state.meArm.left=170;state.log[0].text='foreign';assert.notDeepEqual(l.getState(),state);for(let i=0;i<40;i++)l.identify();assert.equal(l.getState().log.length,20);});
test('native pad dead zone and inverted Y, keyboard/mouse merging and editable ordinary bench snapshots', () => {
  const pad = { connected: true, id: 'test', axes: [.189, .5], buttons: [{ pressed: true }, { pressed: false }, { pressed: false }, { pressed: true }] };
  const input = labInput(new Set(['ArrowRight', 'AltLeft']), new Set([2]), [null, pad]);
  assert.equal(input.horizontal, 1);
  assert.equal(input.vertical, -.5);
  assert.deepEqual(input.fire, [true, true, true]);
  assert.equal(input.jump, true);
  assert.equal(labInput(new Set(), new Set(), [{ ...pad, axes: [Infinity, NaN] }]).horizontal, 0);

  const lab = new InputDeviceLab(), scene = buildDeviceBench();
  assert.doesNotThrow(() => validateStoredSceneDefinition(scene));
  const bench = scene.entities.filter(entity => entity.tags.includes('device-bench'));
  assert.equal(bench.filter(entity => entity.id.startsWith('lab-io-')).length, 8);
  assert.ok(bench.every(entity => entity.tags.includes('current-presentation-adapter')));
  assert.ok(deviceBenchCommands(lab.getState()).every(command => command.op === 'update' && scene.entities.some(entity => entity.id === command.id)));
  const edited = structuredClone(scene);
  edited.entities.push({ id: 'authored', type: 'box' });
  assert.doesNotThrow(() => validateStoredSceneDefinition(edited));
});

test('the native Atmel strip ships both textures and reflects the addressed switch only in its profile', async () => {
  execFileSync(process.execPath, ['scripts/vendor-atmel-io-controls.mjs', '--check'], { stdio: 'pipe' });
  const { files } = await productAssetManifest();
  const scene = buildDeviceBench();
  const images = scene.entities.filter(entity => entity.tags.includes('atmel-source-image'));
  assert.equal(images.length, 16);
  assert.equal(scene.entities.find(entity => entity.id === 'lab-atmel-io-strip').visible, false);
  for (const image of images) {
    assert.ok(files.includes(image.asset.url), image.asset.url);
    assert.equal(image.asset.colorKey, '#ffffff');
    assert.ok(image.parentId.startsWith('lab-atmel-switch-'));
  }
  const lab = new InputDeviceLab();
  lab.setProfile('atmel-cubx');
  lab.toggleIo(7);
  const visible = Object.fromEntries(deviceBenchCommands(lab.getState())
    .filter(command => command.patch.visible !== undefined).map(command => [command.id, command.patch.visible]));
  assert.equal(visible['lab-atmel-io-strip'], true);
  assert.equal(visible['lab-bench-body'], false);
  for (let index = 0; index < 8; index++) {
    assert.equal(visible[`lab-atmel-io-${index}-open`], index === 7);
    assert.equal(visible[`lab-atmel-io-${index}-closed`], index !== 7);
  }
  lab.setProfile('atmel-rtc');
  assert.deepEqual(deviceBenchCommands(lab.getState()).filter(command => command.patch.visible !== undefined), [
    { op: 'update', id: 'lab-sonar', patch: { visible: false, transform: { rotationDegrees: [0, 0, 0] } } },
    { op: 'update', id: 'lab-bench-body', patch: { visible: true } },
    { op: 'update', id: 'lab-atmel-io-strip', patch: { visible: false } },
  ]);
});
