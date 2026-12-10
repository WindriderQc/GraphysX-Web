import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import{fileURLToPath}from'node:url';import{Quaternion,Vector3}from'three';import{unityBlocks,unityObjects,unityPose,unityField}from'./ballz18-source.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),fixtures=path.join(root,'scripts/fixtures/native-gameplay'),hash=b=>createHash('sha256').update(b).digest('hex');
export const SOURCE_PATHS={archive:[
 'Scene3D/GamePlayScreen.cpp','Scene3D/GamePlayScreen.h','Scene3D/SelectRaceScreen.cpp','Scene3D/AfterRaceScreen.cpp','Scene3D/LapChecker.h','Scene3D/BallZLevel.h','Scene3D/Anneaux.cpp','GraphysX_1/Displayer.cpp','GraphysX_1/Camera.cpp','GraphysX_1/Camera.h','Scene3D/MathGameScreen.cpp','Scene3D/Formulas.cpp','Scene3D/Formulas.h',
 'GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs','GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/MathScreen.cs','GraphysX/ArduinoGUI/ArduinoGUI/LevelList.cs','GraphysX/ArduinoGUI/ArduinoGUI/FormMath.cs','GraphysX/ArduinoGUI/ArduinoGUI/FormMath.Designer.cs',
 'Yanik C++ BCKUP/BallZ 2011/Scene.cpp','Yanik C++ BCKUP/BallZ 2011/3DScenes.cpp','Yanik C++ BCKUP/BallZ 2011/CLBallZ.cpp','Archive/bckup/Displayer.cpp',
 'GraphysX_1/Spline3D.cpp','GraphysX (2016)/Spline3D.cpp'],unity:[
 'Assets/!Scenes/Level01.unity','Assets/Scripts/CameraFollow.cs','Assets/Scripts/CameraFollow.cs.meta','Assets/Scripts/HalfLapTrigger.cs','Assets/Scripts/LapCompletedTrigger.cs','Assets/Scripts/LapTimeManager.cs','Assets/Scripts/Countdown.cs','Assets/Scripts/Ctrler.cs','Assets/Scripts/CtrlerAI_Ball.cs']};
const sourceRoots={archive:process.argv.find(a=>a.startsWith('--archive='))?.slice(10)??'C:/Users/Yanik/codes/GraphysX',unity:process.argv.find(a=>a.startsWith('--unity='))?.slice(8)??'E:/Media/Datalake/bckup/Unity Projects/BallZ18'};
async function capture(){await fs.mkdir(fixtures,{recursive:true});const sources=[];for(const [family,files]of Object.entries(SOURCE_PATHS))for(const [i,file]of files.entries()){const b=await fs.readFile(path.join(sourceRoots[family],file)),fixture=family+'-'+i+'.txt';await fs.writeFile(path.join(fixtures,fixture),b);sources.push({family,path:file,fixture,bytes:b.length,sha256:hash(b)});}await fs.writeFile(path.join(fixtures,'sources.json'),JSON.stringify(sources,null,2)+'\n');}
export async function nativeGameplayEvidence({audit=false}={}){
 const sources=JSON.parse(await fs.readFile(path.join(fixtures,'sources.json'))),text=async file=>{const s=sources.find(s=>s.path===file);assert.ok(s,file);return(await fs.readFile(path.join(fixtures,s.fixture))).toString('utf8');};
 assert.equal(sources.length,Object.values(SOURCE_PATHS).flat().length);for(const s of sources){const b=await fs.readFile(path.join(fixtures,s.fixture));assert.equal(b.length,s.bytes);assert.equal(hash(b),s.sha256);if(audit)assert.equal(hash(await fs.readFile(path.join(sourceRoots[s.family],s.path))),s.sha256,s.path);}
 const gameplay=await text('Scene3D/GamePlayScreen.cpp'),header=await text('Scene3D/GamePlayScreen.h'),math=await text('Scene3D/Formulas.cpp'),arduino=await text('GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs');
 assert.match(gameplay,/getScore\(\) == 2/);assert.match(gameplay,/mapSize->x \/ 2, 10\.0f/);assert.match(header,/\/\*[\s\S]*5\/10 Laps[\s\S]*2\/5 minutes race[\s\S]*\*\//);assert.match(arduino,/ringScore \/ time\) \* 100000000/);assert.match(math,/y = a\*pow\(x,2\) \+ b\*x \+ c/);
 const lapChecker = await text('Scene3D/LapChecker.h');
 const sampleEveryUpdates = Number(lapChecker.match(/^#define SAMPLING_FRAMES (\d+)/m)?.[1]);
 assert.equal(sampleEveryUpdates, 100);
 assert.match(gameplay, /lapChecker->IsLapCompleted\(zkPos\)/);
 assert.match(lapChecker, /clSplineGhost->setVisible\(false\)/);
 assert.match(lapChecker, /clSplineGhost->addNode\(BallPos\)/);
 assert.match(lapChecker, /clSplineLastLap->setSpline\(clSplineGhost->getSpline\(\)\);\s*clSplineGhost->clear\(\)/);
 const splineSources = ['GraphysX_1/Spline3D.cpp', 'GraphysX (2016)/Spline3D.cpp'];
 for (const file of splineSources) assert.match(await text(file), /sLine3D\(prev, vec, RGBA_YELLOW\)/);
 const blocks=unityBlocks(await text('Assets/!Scenes/Level01.unity')),camera=unityObjects(blocks).find(o=>o.name==='Main Camera');assert.ok(camera);const pose=unityPose(camera),component=camera.components.find(c=>c.type===20);assert.ok(component);const fov=Number(unityField(component.body,'field of view'));assert.equal(fov,60);const target=new Vector3(0,0,1).applyQuaternion(new Quaternion().fromArray(pose.rotation)).multiplyScalar(10).add(new Vector3(...pose.position)).toArray();const guid=(await text('Assets/Scripts/CameraFollow.cs.meta')).match(/^guid: (\w+)/m)[1],attached=camera.components.some(c=>c.body.includes(guid));assert.equal(attached,false);
 const profiles=JSON.parse(await fs.readFile(path.join(fixtures,'profiles.json')));assert.equal(profiles.length,8);assert.equal(new Set(profiles.map(p=>p.id)).size,8);
 return {schema:'graphysx.native-gameplay/v1',sources,profiles,unityCamera:{position:pose.position,target,fov,followScriptAttached:attached},findings:[
  {id:'scene3d-goal',state:'implemented',sources:['Scene3D/GamePlayScreen.cpp','Scene3D/LapChecker.h'],detail:'Any two rings complete either Suzanne level; halfway then finish count laps independently, without a native lap target.'},
  {id:'scene3d-last-lap-trace',state:'implemented',sources:['Scene3D/GamePlayScreen.cpp','Scene3D/LapChecker.h',...splineSources],sampleEveryUpdates,color:'#ffff00',detail:'LapChecker records the ball in a hidden spline, copies it at the valid finish and clears the recording. Both CLSpline3D sources draw straight yellow segments. The Web port counts active simulation updates per run and keeps the sampling phase across laps.'},
  {id:'race-options',state:'todo-only',sources:['Scene3D/GamePlayScreen.h','Scene3D/SelectRaceScreen.cpp'],detail:'All rings /5 or10 laps /2 or5 minutes are TODO notes. The retained Start callback changes screen without transferring those options.'},
  {id:'native-speed-field',state:'unimplemented-field',sources:['GraphysX_1/Displayer.cpp'],detail:'Time, Score and Lap are populated; Speed literally displays an unfinished Globalvar message.'},
  {id:'arduino-scoring',state:'implemented-with-opaque-dependency',sources:['GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs'],detail:'ScoreBest = ringScore / LChecker.getLapTime() *1e8. LChecker/RingSys internals and Cam_alignWith implementation are not established in this source set; current seconds, pickups and entry-camera interpretation are disclosed adapters.'},
  {id:'native-host-extras',state:'remaining',sources:['Scene3D/GamePlayScreen.cpp','GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs'],detail:'Shared host extras (airplane/rescue helpers, temporary humans, projectiles and test objects) remain separate from these level-specific compositions. C# y<-5 delegates goCatch/isCatched to an opaque helper.'},
  {id:'unity-camera',state:'serialized-fixed-camera',sources:['Assets/!Scenes/Level01.unity','Assets/Scripts/CameraFollow.cs'],detail:'The retained Main Camera pose and60deg FOV are used. CameraFollow.cs exists but is not attached to this scene camera.'},
  {id:'math-screens',state:'demonstration-not-scored-game',sources:['Scene3D/MathGameScreen.cpp','Scene3D/Formulas.cpp','GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/MathScreen.cs'],detail:'10000 cubes in100 lanes, integer x, z*1.5, raw parabola/slope. X is read but unused by both equations. Native .NET molecule constructor is opaque; its cube size/colour follows the explicit current C++-informed adapter.'},
  {id:'unhosted-studies',state:'remaining',sources:['Yanik C++ BCKUP/BallZ 2011/3DScenes.cpp'],detail:'World1/Map1 and other unhosted slides keep their current disclosed challenges; no completed native rules/HUD/camera binding is invented from a model name.'}
 ],adapters:['Rapier/current rendering and current safe input/pause replace the native engine.','Native GUI font/coordinates are translated into responsive HTML; elapsed clocks use simulation time.','Source trigger proximity and helper internals are not native solver parity. Unity trigger pose is retained in the original profile; the existing modern challenge keeps its finish repair.','A source profile is ordinary saved rules/presentation/formula data, not a second scene/player runtime.']};
}
export async function nativeGameplayEvidenceV3(options) {
 const previous = await nativeGameplayEvidence(options);
 const arduino = JSON.parse(await fs.readFile(path.join(root, 'src/content/arduino-native.json')));
 for (const asset of [...Object.values(arduino.media), arduino.flame.atlas]) {
  const bytes = await fs.readFile(path.join(root, 'public', asset.url));
  assert.equal(bytes.length, asset.bytes, asset.url);
  assert.equal(hash(bytes), asset.sha256, asset.url);
 }
 const arduinoFindings = [
  { id: 'arduino-scoring', state: 'recovered', sources: ['GraphysX/RingSys.cpp', 'GraphysX/Clock.cpp', 'GraphysX/LapChecker.cpp', 'ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs'], detail: 'RingSys returns single-precision 100 * picked / original count. LapChecker subtracts integer millisecond clock timestamps, tests the ball center inside the halfway and finish bounds, and retains the previous trace sampled every 100 updates. Score is percent / milliseconds * 1e8. A ring is collected within 0.6 native units, at most one per update.' },
  { id: 'arduino-camera', state: 'recovered-with-angle-conversion', sources: ['GfxNet/scEditor.cpp', 'GraphysX/Camera.cpp', 'Deps/TV3D65.dll'], detail: 'Radius is the board half-diagonal plus 4, yaw follows the ball sector, and elevation is 15 + 40 * radial distance / radius. TV3D expects radians; its literal raw pitch often put the camera under the board. The Web version converts the intended degrees and smooths the moving pose.' },
  { id: 'arduino-rescue', state: 'recovered-with-bounded-web-fall', sources: ['GfxNet/Airplane.cpp', 'GraphysX/Airplane.cpp', 'GraphysX/Airplane.h', 'GraphysX/Mesh.cpp', 'GraphysX/PhysGeom.cpp'], detail: 'AirplaneLP departs the four stored nodes when the ball drops below -5. The second SetPathSpeed call selects 1.5 nodes/s, target samples are appended every 26 active updates, and a catch within 5 returns the ball to (5,2,5). The Web fall stops at -7 and duplicate target samples are elided.' },
  { id: 'arduino-host-extras', state: 'partially-recovered', sources: ['ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs', 'StockRoom/levelList.xml', 'GraphysX/Human.cpp', 'GraphysX/ZombieKiller.cpp'], detail: 'The runway, ten Coke cylinders, SuperCage, and Level 2 ten flame humans are in the scene. Human wandering uses short deterministic editable paths. The archived ShootBullet body delegates no shot because its launch line is commented out. Native smoke, ring burst, exact materials and persistent local bests remain separate work.' },
 ];
 return {
  ...previous,
  profiles: previous.profiles.map(profile => profile.kind === 'lap-score' ? {
   ...profile,
   summary: 'Vingt anneaux, tours continus, score par pourcentage et avion de secours.',
   cameraNote: 'La caméra tourne avec la bille autour du plateau. L’inclinaison d’origine est convertie en radians et le mouvement est lissé.',
   sources: [...profile.sources, 'GraphysX/LapChecker.cpp', 'GraphysX/RingSys.cpp', 'GraphysX/Camera.cpp', 'GraphysX/Airplane.cpp'],
  } : profile),
  findings: [...previous.findings.filter(finding => !['arduino-scoring', 'native-host-extras'].includes(finding.id)), ...arduinoFindings],
  adapters: [...previous.adapters, 'The ArduinoGUI ports use source-proven lap math, stable Web rescue depth and a corrected camera angle. The current solver and input layer are still used.'],
  arduino,
 };
}
export async function nativeGameplayEvidenceV4(options) {
 const previous = await nativeGameplayEvidenceV3(options);
 const effects = JSON.parse(await fs.readFile(path.join(root, 'src/content/arduino-effects.json')));
 const asset = effects.texture.png;
 const bytes = await fs.readFile(path.join(root, 'public', asset.url));
 assert.equal(bytes.length, asset.bytes, asset.url);
 assert.equal(hash(bytes), asset.sha256, asset.url);
 const dds = await fs.readFile(path.join(root, 'public/assets/textures/suzanne1/particle.dds'));
 assert.equal(dds.length, effects.texture.bytes);
 assert.equal(hash(dds), effects.texture.sha256);
 assert.equal(effects.revision, previous.arduino.revision);
 return {
  ...previous,
  profiles: previous.profiles.map(profile => profile.kind === 'lap-score' ? {
   ...profile,
   summary: profile.id === 'arduino-level2'
    ? 'Vingt anneaux, humains en flammes avec leur fumée TV3D, avion de secours et record par niveau.'
    : 'Vingt anneaux avec leur effet de ramassage TV3D, tours continus, avion de secours et record par niveau.',
  } : profile),
  findings: [
   ...previous.findings.map(finding => finding.id === 'arduino-host-extras' ? {
    ...finding,
    detail: 'The runway, ten Coke cylinders, SuperCage and Level 2 flame humans are in the scene. Human wandering uses short deterministic editable paths. Native materials and Arduino input still differ. The archived ShootBullet launch line is commented out.',
   } : finding),
   { id: 'arduino-particles', state: 'recovered-with-current-integrator', sources: effects.sources.map(file => file.path),
    detail: 'The two C++ point emitters use the same original particle.dds. Measured TV3D defaults include −0.5 native-unit vertical gravity, source-alpha blend and alpha change. Smoke is born 4 radii above a Level 2 actor. The single red pickup emitter restarts on the latest accepted ring. PNG retains the original decoded pixels. Current 120 Hz seeded motion, alpha fade and interval timing adapt the legacy renderer.' },
   { id: 'arduino-records', state: 'recovered-with-browser-storage', sources: ['ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs', 'ArduinoGUI/ArduinoGUI/LevelList.cs', 'StockRoom/levelList.xml'],
    detail: 'The personal best is a single-precision maximum per source profile. A valid lap commits its best in the browser, with transactional comparison across tabs. StockRoom scores remain separately labelled archive references.' },
  ],
  arduinoEffects: effects,
 };
}
export async function nativeGameplayEvidenceV5(options) {
 const previous = await nativeGameplayEvidenceV4(options);
 const motion = JSON.parse(await fs.readFile(path.join(root, 'src/content/arduino-human-motion.json')));
 assert.equal(motion.schema, 'graphysx.arduino-human-motion/v1');
 assert.equal(motion.revision, previous.arduino.revision);
 return {
  ...previous,
  profiles: previous.profiles.map(profile => profile.id === 'arduino-level2' ? {
   ...profile,
   summary: 'Vingt anneaux, dix humains en flammes qui roulent et changent de direction, avion de secours et record local.',
   sources: [...profile.sources, 'GraphysX/Human.cpp', 'GraphysX/Human.h'],
  } : profile),
  findings: [
   ...previous.findings.map(finding => finding.id === 'arduino-host-extras' ? {
    ...finding,
    detail: 'The runway, ten Coke cylinders, SuperCage and Level 2 flame humans are in the scene. Native materials and Arduino input still differ. The archived ShootBullet launch line is commented out.',
   } : finding),
   {
    id: 'arduino-human-wander', state: 'recovered-with-current-solver', sources: motion.sources.map(file => file.path),
    detail: 'Level 2 spawns ten dynamic Humans at height 2.5 with X and Z sampled from [2, board width − 2]. Human normalizes two independent uniform components, rotates its current direction by up to ±40° every 21 updates and applies a horizontal force of 0.2 native units. The archived TV3D DLL confirms degree-mode yaw. Newton 3.14 probe confirms the default damping and measures pre-contact motion. The Web uses Rapier contact, a 60 Hz simulation clock and a stored seed per actor.',
   },
  ],
  arduinoHumanMotion: motion,
 };
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.includes('--capture'))await capture();
 const d=await nativeGameplayEvidence({audit:process.argv.includes('--audit-source')}),out=path.join(root,'public/assets/ports/native-gameplay-v2.json'),encoded=JSON.stringify(d,null,2)+'\n';
 if(process.argv.includes('--check'))assert.equal((await fs.readFile(out,'utf8')).replace(/\r\n/g,'\n'),encoded);else await fs.writeFile(out,encoded);
 const current = await nativeGameplayEvidenceV3();
 const currentOut = path.join(root, 'public/assets/ports/native-gameplay-v3.json');
 const currentText = JSON.stringify(current, null, 2) + '\n';
 if (process.argv.includes('--check')) assert.equal((await fs.readFile(currentOut, 'utf8')).replace(/\r\n/g, '\n'), currentText);
 else await fs.writeFile(currentOut, currentText);
 const effects = await nativeGameplayEvidenceV4();
 const effectsOut = path.join(root, 'public/assets/ports/native-gameplay-v4.json');
 const effectsText = JSON.stringify(effects, null, 2) + '\n';
 if (process.argv.includes('--check')) assert.equal((await fs.readFile(effectsOut, 'utf8')).replace(/\r\n/g, '\n'), effectsText);
 else await fs.writeFile(effectsOut, effectsText);
 const motion = await nativeGameplayEvidenceV5();
 const motionOut = path.join(root, 'public/assets/ports/native-gameplay-v5.json');
 const motionText = JSON.stringify(motion, null, 2) + '\n';
 if (process.argv.includes('--check')) assert.equal((await fs.readFile(motionOut, 'utf8')).replace(/\r\n/g, '\n'), motionText);
 else await fs.writeFile(motionOut, motionText);
 console.log(JSON.stringify({passed:true,profiles:d.profiles.length,sources:d.sources.length,unityFollowAttached:d.unityCamera.followScriptAttached}));
}
