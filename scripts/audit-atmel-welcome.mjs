import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const archive = process.argv.find(arg => arg.startsWith("--archive="))?.slice(10);
assert.ok(archive, "Supply --archive=path/to/GraphysX");
const read = file => readFile(path.join(archive, file));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const sources = {
  "Atmosphere.cpp": "b179c1ec400a3df1cd2d97c9145a1dc7fe4a44555dd4dfa9d61ea9ec8a3d8dfb",
  "Atmosphere.h": "cef62f2a1a0ab01eb270c241e64ae4ab3039cc2235014bf0355491b2d4cb6703",
  "Clock.cpp": "8def37a82d9ab0c6daa2e2e6e1e28b41bb78dd39b566057e912b3f385848a177",
  "Clock.h": "2dcce3f957b43daae799efb41907cabe70887926b5f5be710ac4e1cef501d7b9",
  "Global.cpp": "abac2e86bacfce3de0a338d786a234541b814f7d4833af590dcdd8a6d77025e4",
  "Area.cpp": "f28950e4c191ab9f1524e535c4a7721151cad9ab46e4144664d12ceb203d34ff",
  "Animation.cpp": "82d3ee7d8f699df8037ceb3a090eed3a0c758a559506b40a9b7c3819d076ca88",
  "CubXScene.cpp": "25626834a79e4d8a86f78598ec10f0f6a6c7e81aa94f445d9eae1ded45047ff0",
  "Effect.cpp": "a9840e2ba81bc58a468dd194d6bc3a240a9fd13cb51f3c4b20c2f42e2ed6eb2b",
  "BlocNote.cpp": "b7458a54fc1c65b7800e66c2c500fd8ee767862fac9b13a8c50dd102638a6a14",
  "BlocNote.h": "52a1d982221a62019bd29aac9f874593ebfe372c8f74262b97cf6a24a8ca6ff1",
  "NotesManager.cpp": "c7e480ba9544c77653cd3ce4b916cb9145db26d4e2e2b9eee178736d20d8b34f",
  "NoteMgrGUI.cpp": "9a46bd1ae726bb451d7e8e531d8c608ae4e71365f54ef17db8fa9d93d08a1b58",
};
const files = {};
for (const [name, expected] of Object.entries(sources)) {
  const bytes = await read("AtmelCubx/AtmelCubx/" + name);
  assert.equal(hash(bytes), expected, name);
  files[name] = bytes.toString("latin1");
}
const area = files["Area.cpp"];
const atmosphere = files["Atmosphere.cpp"];
assert.match(files["Global.cpp"], /SetbLOAD_ATMOSPHERE\(true\);[\s\S]*?SetRenderAtmos\(true\);/);
assert.match(files["Clock.h"], /#define MILLISEC_PER_DAY 86400000/);
assert.match(files["Clock.cpp"], /fTotalTimeElapsed = 0;\s*lTimeScale = 2000;/);
assert.match(atmosphere, /clClock->update\(TimeElapsed\);\s*lTimeOfDay = clClock->getTimeOfDay\(\);/);
assert.match(atmosphere, /SkyBox_SetTexture\(texNightFront[\s\S]*?SkyBox_SetTexture\(texDayFront/);
assert.match(atmosphere, /WaterHeight = 85;\s*pWaterMesh->AddFloor\(iDUDV, -2048, -2048, 2048, 2048, WaterHeight, 16, 16, true\);/);
assert.match(atmosphere, /SetWaterReflectionBumpAnimation\(pWaterMesh,true,0.5,0.5\)/);
const cubxMode = area.slice(area.indexOf("case CUBX_MODE:"), area.indexOf("case BALLZ_MODE:"));
const flightMode = area.slice(area.indexOf("case FLIGHTX_MODE:"), area.indexOf("pScene->FinalizeShadows"));
assert.match(cubxMode, /clWater->StartReflectRender\(\);[\s\S]*?clWater->StartRefractRender\(\);[\s\S]*?clAtmos->UpdateAndRender\(TimeElapsed\);\s*clWater->Render\(\);/);
assert.match(flightMode, /clAtmos->UpdateAndRender\(TimeElapsed\);\s*\/\/clWater->Render\(\);/);
const selectors = JSON.parse(await readFile(new URL("./fixtures/selectors-sources.json", import.meta.url)));
const skies = selectors.assets.filter(asset => /\/sky\/(clearnight|lostvalley)\//.test(asset.url));
assert.equal(skies.length, 12);
for (const asset of skies) {
  const source = selectors.sourceFiles.find(file => file.path === asset.source);
  assert.equal(hash(await read(source.path)), source.sha256, source.path);
  assert.equal(hash(await readFile(new URL("../public" + asset.url, import.meta.url))), asset.sha256, asset.url);
  assert.ok(atmosphere.toLowerCase().includes(path.basename(source.path).toLowerCase()));
}
for (const [file, url] of [["sun.jpg", "textures/sun.jpg"], ["distortiontexture.dds", "selectors/car/distortiontexture.dds"]]) {
  const bytes = await read("Yanik C++ BCKUP/Media/Models/" + file);
  assert.deepEqual(await readFile(new URL("../public/assets/" + url, import.meta.url)), bytes);
}
const camera = JSON.parse(await readFile(new URL("../test/fixtures/revival/tv3d-camera.json", import.meta.url)));
for (const [file, expected] of Object.entries(camera.sha256)) {
  assert.equal(hash(await read(file)), expected, file);
}
assert.match((await read("AtmelCubx/AtmelCubx/Screensaver.cpp")).toString("latin1"),
  /RotateAroundMesh\(OriginMesh, true, 5, 1000, 500\)/);
assert.match((await read("Yanik C++ BCKUP/CubXSolution/3DScenes.cpp")).toString("latin1"),
  /fActualAngle = fActualAngle \+ fRotationAngle;\s*pTVCamera->RotateAroundMesh\(mCameraAim,true,fActualAngle,500\)/);
const pins = JSON.parse(await readFile(new URL("../src/content/cubx-atmel-sources.json", import.meta.url)));
const displayPin = pins.records.find(item => item.source.endsWith("/ClockDisplay.cpp"));
const display = await read(displayPin.source);
assert.equal(hash(display), displayPin.sha256);
const layout = display.toString("latin1");
assert.match(layout, /pLeftArrow->RotateZ\(90,false\);[\s\S]*?pRightArrow->RotateZ\(180,false\);/);
assert.match(layout, /pMinus->CreateBox\(80\* size,15\* size,10\* size,false\)/);
assert.match(layout, /pDisplaySelect->CreateBox\(300\*size,125\*size,10\*size,false\)/);
assert.match(layout, /pNumSelect->SetScale\(1.25\*size,1.25\*size,1.75\*size\)/);
assert.match(layout, /pAccept->LoadTVM\("Media\\\\Accept.tvm", true,true\)/);
for (const variant of ["AtmelCubx", "AtmelCubx 1", "AtmelCubxCar"]) {
  assert.equal(hash(await read("Yanik C++ BCKUP/" + variant + "/CubXScene.cpp")), sources["CubXScene.cpp"]);
}
const clicks = files["CubXScene.cpp"].split("void CLCubXScene::DomoticClickedAction")[1];
for (const clock of ["LightTimeOn", "LightTimeOff", "FanTimeOn", "FanTimeOff"]) {
  for (const action of ["DisplaySelect", "Accept"]) assert.ok(clicks.includes(clock + "->p" + action + "->iMeshIndex"));
  for (const action of ["LeftArrow", "RightArrow", "Plus", "Minus"]) assert.equal(clicks.includes(clock + "->p" + action + "->iMeshIndex"), clock === "LightTimeOn");
}
const cubx = pins.records.find(item => item.source.endsWith("/CubX.cpp"));
const controller = await read(cubx.source);
assert.equal(hash(controller), cubx.sha256);
assert.match(controller.toString("latin1"), /RotForce\.x = 20; RotForce\.y = 20; RotForce\.z = 20;/);
assert.match(controller.toString("latin1"), /case SLEEPING:[\s\S]*?RotForce,[\s\S]*?ElapsedTime\/1000/);
for (const axis of ["x", "y", "z"]) assert.ok(files["Animation.cpp"].includes(`VecRotation.${axis} + (Force.${axis} * SpeedFactor)`));
assert.match(area, /case CUBX_MODE:[\s\S]*?clCubXScene->Render\(\);\s*clNotesManager->Render\(\);/);
assert.match(area, /clCubeSys->GetMesh\(\)->iMeshIndex[\s\S]*?clEffect->Start\(\);/);
assert.match(area, /GetAddNoteBtnMesh\(\)->iMeshIndex[\s\S]*?SelectGUI\(NOTEMGR_GUIMODE\);\s*clNotesManager->AddNote\(\);/);
assert.match(files["CubXScene.cpp"], /new CLEffect\("media\\\\PartSys\\\\Explosion1\.tvp", cTV_3DVECTOR\(0,500,0\)/);
assert.match(files["Effect.cpp"], /void CLEffect::Start\(void\)\s*\{\s*bFinished = false;\s*pPartSys->ResetAll\(\);/);
assert.match(files["NotesManager.cpp"], /new CLBlocNote\(50,50,10, "Default", 1\)/);
assert.match(files["BlocNote.h"], /#define CAPACITY 50\s+#define DEPTH\s+10/);
assert.match(files["BlocNote.cpp"], /pAddNoteBtn->SetPosition\(0,-250,0\)/);
assert.match(files["BlocNote.cpp"], /Column = i\/DEPTH[\s\S]*?ColumnRank = i % DEPTH[\s\S]*?Column \* \(Width \+ Width\/2\)[\s\S]*?ColumnRank\*Depth[\s\S]*?\(ColumnRank\)\*Depth/);
assert.match(files["BlocNote.cpp"], /iActiveNotes < CAPACITY[\s\S]*?clNotes\[iActiveNotes\]->pNoteMesh->Enable\(true\);\s*iActiveNotes\+\+;/);
assert.match(files["NoteMgrGUI.cpp"], /NoteMgrGUI\.layout[\s\S]*?NoteMgrGUIRoot\/QuitBtn[\s\S]*?NoteMgrGUIRoot\/NoteWnd/);
const library = JSON.parse(await readFile(new URL("../server/native-particles-v2.json", import.meta.url)));
const preset = library.readable.find(item => item.id === "compiled-explosion1");
const compiled = await read(preset.source.path);
assert.equal(hash(compiled), preset.source.sha256);
assert.deepEqual(await read("Archive/bckup/BallZ2015.bckup/Media/explosion1.TVP"), compiled);
assert.deepEqual(preset.emitters.map(emitter => emitter.maxParticles), [10, 64, 8]);
assert.ok(preset.emitters.every(emitter => !emitter.looping));
console.log("Atmel welcome: 14 controller pins, seven camera pins, 12 sky faces, sun, water, 50 plates, three one-shot emitters and 20 degrees/s per axis.");
