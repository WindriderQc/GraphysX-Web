import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchPersistentSmokeContext,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,sceneDocument,canonicalScene,drawStudio,readStoredScene,enterCompleteStudio} from './studio-smoke-helpers.mjs';

const base=process.env.SMOKE_BASE??'http://127.0.0.1:4274/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/native-gameplay');await fs.mkdir(output,{recursive:true});
const tv3dFlight = JSON.parse(await fs.readFile(new URL('./fixtures/suzanne-airplane/tv3d-motion.json', import.meta.url), 'utf8'));
const profile=await fs.mkdtemp(path.join(output,'native-games-profile-')),errors=[],receipts=[],captures=[],renderedPixelProbes=[];let context,page;
const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const attach=async()=>{page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});};
const settle=async()=>{await page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??'{}').application?.ready);await page.evaluate(()=>{window.__GRAPHYSX__.pause(true);window.__GRAPHYSX_HOST__.setRenderOnDemand(true);});};
const open=async id=>{await page.goto(new URL('?app=native-games&profile='+id+'&intro=0',base).href);await settle();assert.equal((await state()).selected,id);};
const choose=async id=>{await page.selectOption('[data-ng-profile]',id);await page.waitForFunction(id=>JSON.parse(window.render_game_to_text()).application.selected===id,id);await settle();};
const shot=async name=>{await page.evaluate(()=>{window.__GRAPHYSX_HOST__.setFramesSuspended(false);window.__GRAPHYSX_HOST__.requestRender();});await drawStudio(page);const png=await page.screenshot({path:path.join(output,'native-gameplay-'+name+'.png')});captures.push(name);
 if(name==='math-cpp-overview'||/^responsive-\d+$/.test(name)){
  const pixels=await page.evaluate(async data=>{const im=new Image();im.src='data:image/png;base64,'+data;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);const rgba=ctx.getImageData(0,0,c.width,c.height).data,panel=document.querySelector('.gx-ng-card').getBoundingClientRect(),compact=innerWidth<740,left=compact?12:Math.ceil(panel.right)+8,right=innerWidth-16,top=80,bottom=compact?Math.floor(panel.top)-8:innerHeight-20;let red=0,blue=0;for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const i=(y*c.width+x)*4,r=rgba[i],g=rgba[i+1],b=rgba[i+2];if(r>g+25&&r>b+25)red++;if(b>r+25&&b>g+25)blue++;}return{red,blue,width:innerWidth,height:innerHeight,region:{left,right,top,bottom}};},png.toString('base64'));
  assert.ok(pixels.red>20&&pixels.blue>20,'The actual screenshot must render both ends of the molecule gradient: '+JSON.stringify(pixels));renderedPixelProbes.push({name,...pixels});
 }
 return png;
};
const play=async()=>{await page.click('[data-ng-play]');await page.evaluate(()=>window.__GRAPHYSX__.pause(true));await drawStudio(page);assert.equal((await state()).phase,'playing');};
const reach=async selectors=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const s of selectors){const el=page.locator(s);await el.scrollIntoViewIfNeeded();assert.ok(await el.evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>=24&&r.height>=44&&(hit===e||e.contains(hit));}),s+' reachable target');}};
const probe=async()=>page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__,a=window.__GRAPHYSX__,p=a.rules.get().presentation.camera;return{actual:h.camera.position.toArray(),expected:p.position,fov:h.camera.fov,expectedFov:p.fov,target:h.orbitTarget.toArray(),expectedTarget:p.target};});
const near=(actual,expected)=>actual.forEach((n,i)=>assert.ok(Math.abs(n-expected[i])<1e-5,`${actual} != ${expected}`));
const probeArduino = () => page.evaluate(() => {
 const a = window.__GRAPHYSX__, h = window.__GRAPHYSX_HOST__, rules = a.rules.get();
 const subject = h.world.getEntityObject(rules.subjectId);
 const ball = subject.getWorldPosition(subject.position.clone()).toArray();
 const {center, radius} = rules.presentation.camera.orbit;
 return { ball, target: h.orbitTarget.toArray(), camera: h.camera.position.toArray(), center, radius };
});
async function checkRingDisplay(id) {
 await page.waitForFunction(() => document.querySelectorAll('.gx-bz-arduino img').length === 20);
 const display = await page.evaluate(async () => {
  const root = document.querySelector('.gx-bz-arduino');
  const images = [...root.querySelectorAll('img')];
  await Promise.all(images.map(img => img.decode()));
  const boxes = images.map(img => img.getBoundingClientRect());
  const first = boxes[0], last = boxes.at(-1);
  const title = root.querySelector('strong');
  const obstacles = [...document.querySelectorAll('.gx-bz-hud,[data-ng-menu],.gx-bz-touch-btn,.gx-display-settings>summary')]
   .map(el => el.getBoundingClientRect()).filter(r => r.width);
  return {
   title: title.textContent, width: innerWidth, height: innerHeight,
   top: first.top, right: innerWidth-first.right, bottom: last.bottom,
   visible: boxes.every((r,i) => r.width > 0 && r.height > 0 && r.x === first.x && (!i || r.y >= boxes[i-1].bottom-.1)),
   overlap: [...boxes,title.getBoundingClientRect()].some(r => obstacles.some(o => r.right>o.left && r.left<o.right && r.top<o.bottom && r.bottom>o.top)),
  };
 });
 assert.equal(display.title,'BallZ!');
 assert.ok(display.visible && !display.overlap && display.top === 20 && Math.abs(display.right-5)<1 && display.bottom<=display.height,JSON.stringify(display));
 receipts.push({profile:id,ringDisplay:display});
}
// Real trigger volumes and the shared Rapier stepping path. This is a functional crossing
// probe, not a claim that keyboard driving completed the whole course.
const cross=async id=>page.evaluate(id=>{const a=window.__GRAPHYSX__,r=a.rules.get(),subject=r.subjectId,target=a.query({ids:[id]})[0];if(!target)throw Error('Missing trigger '+id);const p=target.position;for(const point of [[p[0]+200,p[1]+30,p[2]+200],p]){const x=a.update(subject,{transform:{position:point}});if(!x.ok)throw Error(x.error);a.step(.05);}return a.rules.status();},id);

async function flightOverview(name) {
  await reach(['[data-ng-flight]']);
  await page.click('[data-ng-flight]');
  assert.equal(await page.locator('[data-ng-flight]').getAttribute('aria-pressed'), 'true');
  await drawStudio(page);
  const framing = await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
    const plane = host.world.getEntityObject('native-suzanne-airplane');
    const path = api.exportDocument().entities.find(entity => entity.id === 'native-suzanne-airplane-path').path;
    const center = plane.getWorldPosition(plane.position.clone());
    const card = document.querySelector('.gx-ng-card').getBoundingClientRect();
    const header = document.querySelector('.gx-ng-header').getBoundingClientRect();
    const points = [...path.points.map(point => center.clone().fromArray(point)), center];
    const screen = points.map(point => {
      point.project(host.camera);
      return { x: (point.x + 1) * innerWidth / 2, y: (1 - point.y) * innerHeight / 2, depth: point.z };
    });
    return { card: { right: card.right, top: card.top }, header: header.bottom, screen, width: innerWidth, height: innerHeight };
  });
  for (const point of framing.screen) {
    assert.ok(point.depth > -1 && point.depth < 1
      && point.x > (framing.width < 740 ? 8 : framing.card.right) && point.x < framing.width - 8
      && point.y > framing.header && point.y < (framing.width < 740 ? framing.card.top : framing.height - 8),
    'The real flight points and airplane must fit clear of the menu: ' + JSON.stringify(framing));
  }
  await shot(name);
  await page.click('[data-ng-frame]');
  assert.equal(await page.locator('[data-ng-flight]').getAttribute('aria-pressed'), 'false');
  receipts.push({ flightOverview: name, pointsInside: framing.screen.length });
}

async function probeAirplaneFlight(name) {
  const sample = () => page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
    const plane = host.world.getEntityObject('native-suzanne-airplane');
    let triangles = 0;
    plane.traverse(object => {
      if (object.isMesh) triangles += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3;
    });
    return {
      position: plane.getWorldPosition(plane.position.clone()).toArray(),
      triangles,
      seconds: host.world.getElapsedSeconds(),
      entities: api.exportDocument().entities.filter(entity => entity.tags.includes('suzanne-source-flight')),
    };
  });
  const start = await sample();
  // The loader expands every source triangle to preserve its per-group material boundaries.
  assert.equal(start.triangles, 9202, 'The rendered airplane uses the recovered TVM triangles');
  assert.equal(start.entities.length, 10);
  const { points } = start.entities.find(entity => entity.type === 'spline').path;
  const stockRoomWaypoint = [24, 24, -48];
  near(points.at(-1), stockRoomWaypoint);
  await drawStudio(page);
  near((await sample()).position, start.position);
  await page.keyboard.press('KeyC');
  await page.evaluate(position => {
    const host = window.__GRAPHYSX_HOST__;
    host.frameView([position[0] + 15, position[1] + 10, position[2] + 22], position, 0);
  }, start.position);
  await shot(name + '-start');
  const stepToNativeSample = async reference => {
    const step = await page.evaluate(seconds => {
      const { world, api } = window.__GRAPHYSX_HOST__;
      const duration = seconds - world.getElapsedSeconds();
      if (duration < 1 / 60 || duration > 30) throw Error('The StockRoom probe must advance the live clock');
      return api.step(duration);
    }, reference.seconds);
    assert.equal(step.ok, true);
    const actual = await sample();
    const [x, y, z] = reference.position;
    const expected = [(x - 20) * 2.4, y * 2.4, (z - 20) * 2.4];
    const error = Math.hypot(...actual.position.map((value, axis) => value - expected[axis]));
    assert.ok(error < .15, 'Airplane position differs from the measured TV3D pose: ' + error);
    assert.deepEqual(actual.entities, start.entities, 'Flight preserves authored path, mesh and controller');
    return { position: actual.position, seconds: actual.seconds, nativePoseError: error };
  };
  const opening = tv3dFlight.render.positionSamples.find(reference => reference.seconds - start.seconds > .4);
  assert.ok(opening && opening.seconds < 3);
  const moved = await stepToNativeSample(opening);
  await shot(name + '-moving');
  const displacement = Math.hypot(...moved.position.map((n, i) => n - start.position[i]));
  assert.ok(displacement > 4, 'The rendered airplane advances during the opening probe');
  const passage = await stepToNativeSample(tv3dFlight.render.seventhPoint);
  await page.evaluate(stockRoomWaypoint => {
    const host = window.__GRAPHYSX_HOST__;
    const [x, y, z] = stockRoomWaypoint;
    host.frameView([x + 15, y + 10, z + 22], stockRoomWaypoint, 0);
  }, stockRoomWaypoint);
  await shot(name + '-stockroom-waypoint');
  await page.keyboard.press('KeyC');
  await drawStudio(page);
  receipts.push({ airplaneFlight: name, meshTriangles: start.triangles, displacement, authoredPathPreserved: true, stockRoomPassage: passage });
}

async function probeSuzanneMouseDrive(name) {
  const aimOffset = [3, -5];
  const expectedHeading = Math.atan2(aimOffset[0], -aimOffset[1]) * 180 / Math.PI;
  const ball = () => page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    return api.query({ ids: [api.rules.get().subjectId] })[0];
  });
  await page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const result = api.rules.reset();
    if (!result.ok) throw Error(result.error);
    api.pause(true);
    api.step(1);
    // Record the real input ramp as the host advances it, without patching time or steering.
    const samples = [], subject = api.rules.get().subjectId;
    const stop = window.__GRAPHYSX_HOST__.subscribeFrame(() => samples.push(api.query({ids: [subject]})[0].steering.thrust));
    window.__scene3dDriveProbe = { samples, stop };
    if (!world.getEntityObject(subject)) throw Error('Missing source ball');
  });
  await drawStudio(page);
  const start = await ball();
  assert.equal(start.steering.driveMode, 'torque');
  assert.equal(start.steering.thrust, 0);
  const pointer = await page.evaluate(({ position, offset }) => {
    const host = window.__GRAPHYSX_HOST__, canvas = host.renderer.domElement;
    host.camera.updateMatrixWorld();
    const point = host.camera.position.clone().set(position[0] + offset[0], 0, position[2] + offset[1]).project(host.camera);
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const x = left + (point.x + 1) * width / 2, y = top + (1 - point.y) * height / 2;
    if (document.elementFromPoint(x, y) !== canvas) throw Error('Ground aim is obscured by the play UI');
    host.setRenderOnDemand(false);
    host.api.pause(false);
    return { x, y };
  }, { position: start.position, offset: aimOffset });
  await page.mouse.move(pointer.x, pointer.y);
  const aimed = (await ball()).steering;
  assert.equal(aimed.thrust, 0, 'Aiming without holding the button must coast');
  const angleError = Math.abs((aimed.headingDegrees - expectedHeading + 540) % 360 - 180);
  assert.ok(angleError < 8, `Mouse heading ${aimed.headingDegrees} must match ground aim ${expectedHeading}`);
  await page.mouse.down();
  await page.waitForFunction(({ position, offset }) => {
    const api = window.__GRAPHYSX__, ball = api.query({ ids: [api.rules.get().subjectId] })[0];
    const alongAim = ((ball.position[0] - position[0]) * offset[0] + (ball.position[2] - position[2]) * offset[1]) / Math.hypot(...offset);
    return ball.steering.thrust >= .99 && alongAim > .04;
  }, { position: start.position, offset: aimOffset });
  const rolled = (await ball()).position;
  const travel = ((rolled[0] - start.position[0]) * aimOffset[0] + (rolled[2] - start.position[2]) * aimOffset[1]) / Math.hypot(...aimOffset);
  await page.mouse.up();
  await page.waitForFunction(() => {
    const api = window.__GRAPHYSX__;
    return api.query({ ids: [api.rules.get().subjectId] })[0].steering.thrust === 0;
  });
  const samples = await page.evaluate(() => {
    const { samples, stop } = window.__scene3dDriveProbe;
    stop();
    delete window.__scene3dDriveProbe;
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
    return samples;
  });
  const full = samples.findIndex(value => value >= .99);
  assert.ok(full > 0 && samples.slice(0, full).some(value => value > 0 && value < .95), 'Source throttle ramps up');
  assert.ok(samples.slice(full + 1).some(value => value > 0 && value < .95), 'Source throttle ramps down');
  await shot(name);
  receipts.push({ sourceMouseDrive: name, travel, angleError, rampUp: true, rampDown: true, neutralOnRelease: true });
}

async function probeSuzanneTrace(name) {
  const before = canonicalScene(await sceneDocument(page));
  const probe = await page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    const world = window.__GRAPHYSX_HOST__.world;
    const rules = api.rules.get();
    // Suzanne 2 places ring 4 against its finish. The original lap boxes are tall
    // enough to test their order above pickup height, independently of collection.
    const gatePosition = id => {
      const [x, y, z] = api.query({ ids: [id] })[0].position;
      return [x, y + 6, z];
    };
    const move = (position, updates) => {
      if (world.applyHostPoses([{ id: rules.subjectId, position, quaternion: [0, 0, 0, 1] }]) !== 1) {
        throw Error('The source ball must be live');
      }
      const result = api.step(updates / 60);
      if (!result.ok) throw Error(result.error);
    };
    api.pause(true);
    if (!api.rules.reset().ok) throw Error('The source run must reset');
    const start = api.rules.status().lastLapTrace;
    const finish = gatePosition(rules.finish.triggerId);
    move(finish, 1);
    const earlyFinish = api.rules.status().lap;
    const samples = [[-8, 6, -24], [24, 6, -22], [24, 6, 18], [-7, 6, 28]];
    const ball = world.getEntityObject(rules.subjectId);
    const positions = [];
    for (const [index, sample] of samples.entries()) {
      move([180, 70, 180], index === 0 ? 98 : 99);
      move(sample, 1);
      positions.push(ball.position.toArray());
    }
    const pending = api.rules.status().lastLapTrace;
    const hadLineBeforeFinish = Boolean(world.group.getObjectByName('LastLapTrace'));
    move(gatePosition(rules.checkpoints[0].triggerId), 1);
    move(finish, 1);
    const run = api.rules.status();
    const line = world.group.getObjectByName('LastLapTrace');
    const arrowId = api.exportDocument().entities.find(e => e.id === rules.subjectId)?.steering?.arrowId;
    return {
      start, earlyFinish, pending, hadLineBeforeFinish, positions,
      segments: line ? Array.from(line.geometry.getAttribute('instanceStart').data.array) : null,
      color: line?.material.color.getHexString(),
      trace: run.lastLapTrace, lap: run.lap, phase: run.phase, collected: run.collected,
      arrowId, arrowPosition: arrowId ? world.getEntityObject(arrowId).position.toArray() : null,
    };
  });
  assert.deepEqual(probe.start, { lap: 0, samples: 0, visible: false });
  assert.equal(probe.earlyFinish, 0);
  assert.deepEqual(probe.pending, probe.start);
  assert.equal(probe.hadLineBeforeFinish, false);
  assert.deepEqual(probe.trace, { lap: 1, samples: 4, visible: true });
  assert.equal(probe.lap, 1);
  assert.equal(probe.phase, 'running');
  assert.deepEqual(probe.collected, []);
  assert.equal(probe.color, 'ffff00');
  const expectedSegments = probe.positions.slice(1)
    .flatMap((position, index) => [...probe.positions[index], ...position]).map(Math.fround);
  assert.deepEqual(probe.segments, expectedSegments);
  // The source steering marker stores its live anchored position in the scene. Match
  // that one position to the visible marker, and check every other field exactly.
  if (probe.arrowId) before.entities.find(e => e.id === probe.arrowId).transform.position = probe.arrowPosition;
  assert.deepEqual(canonicalScene(await sceneDocument(page)), before, 'Lap samples are not authored scene data');

  await page.keyboard.press('KeyC');
  await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__;
    host.frameView([66, 95, 97], [0, 0, 0], 0);
    host.world.setLapTraceVisible(false);
    host.requestRender();
  });
  await drawStudio(page);
  const withoutLine = await page.screenshot();
  await page.evaluate(() => window.__GRAPHYSX_HOST__.world.setLapTraceVisible(true));
  const png = await shot(name);
  const { yellowPixels, outlinePixels } = await page.evaluate(async images => {
    const readPixels = async data => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 150, canvas.width, canvas.height - 200).data;
    };
    const [hidden, visible] = await Promise.all(images.map(readPixels));
    let yellowPixels = 0, outlinePixels = 0;
    for (let i = 0; i < visible.length; i += 4) {
      const r = visible[i], g = visible[i + 1], b = visible[i + 2];
      const yellowGain = (r + g - 2 * b) - (hidden[i] + hidden[i + 1] - 2 * hidden[i + 2]);
      if (r > 190 && g > 180 && yellowGain > 56) yellowPixels++;
      if (r < 120 && g < 110 && hidden[i] + hidden[i + 1] + hidden[i + 2] - r - g - b > 85) outlinePixels++;
    }
    return { yellowPixels, outlinePixels };
  }, [withoutLine.toString('base64'), png.toString('base64')]);
  assert.ok(yellowPixels > 20 && outlinePixels > 20, 'The rendered trace needs a visible yellow core and contrasting outline: ' + JSON.stringify({ yellowPixels, outlinePixels }));
  receipts.push({ lastLapTrace: name, orderedGates: true, nonAuthored: true, samples: probe.trace.samples, yellowPixels, outlinePixels });
}

try{
 context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'reduce'});await attach();await open('scene3d-suzanne1');
 assert.equal(await page.locator('[data-ng-profile] option').count(),9);
 const originalLibrary=await page.evaluate(()=>localStorage.getItem('graphysx-agent-level-library-v1'));
 for(const id of ['scene3d-suzanne1','scene3d-suzanne2','arduino-level1','arduino-level2','arduino-level3','unity-ballz18','math-cpp','math-csharp']){
  if((await state()).selected!==id)await choose(id);const d=await sceneDocument(page);assert.equal(d.rules.presentation.sourceId,id);assert.equal(d.rules.timer,undefined);assert.equal(d.rules.laps,undefined);
  assert.equal(d.rules.completion,id.startsWith('scene3d')?'collectibles':'manual');
  if(id.startsWith('scene3d')){assert.equal(d.rules.collectibles.targetCount,2);assert.equal(d.rules.collectibles.requiredToFinish,false);assert.equal(d.rules.checkpoints.length,1);assert.equal(d.rules.presentation.lastLapTrace,true);}
  if(id.startsWith('math')){const f=d.entities.find(e=>e.id==='native-molecules').formula;assert.equal(f.layout,'native-grid');assert.equal(f.lanes*f.perLane,10000);assert.equal(f.a,0);assert.equal(f.b,0);assert.equal(f.c,0);assert.equal(f.m,id==='math-cpp'?0:1);}
  if (id.startsWith('arduino')) {
   const level = Number(id.at(-1)), card = page.locator('[data-ng-arena]');
   await card.locator('img').evaluate(img => img.decode());
   assert.equal(await card.locator('img').getAttribute('src'), `/assets/references/screenShotLevel${level}.png`);
   assert.ok((await card.textContent()).includes(['ClearBlue','LostValley','NightSky'][level-1]));
   assert.equal(await card.locator('[data-ng-counts]').textContent(), `Nbr Lap: 3 · Nbr Human: ${level === 2 ? 10 : 0}`);
   assert.equal(await card.locator('[data-ng-archived-record]').textContent(), 'Best Score: '+[29815.1465,122428.984,158507.313][level-1]);
  }
  await shot(id+'-overview');
  if (id.startsWith('scene3d')) await flightOverview(id + '-flight-overview');
  else assert.equal(await page.locator('[data-ng-flight]').isVisible(), false);
  if(['arduino-level1','arduino-level2'].includes(id)){
   const framing=await page.evaluate(()=>{const a=window.__GRAPHYSX__,h=window.__GRAPHYSX_HOST__,e=a.query({ids:['ballz-floor']})[0],panel=document.querySelector('.gx-ng-card').getBoundingClientRect(),header=document.querySelector('.gx-ng-header').getBoundingClientRect();return[-1,1].flatMap(x=>[-1,1].map(z=>{const p=h.camera.position.clone().set(e.position[0]+x*e.geometry.width/2,e.position[1],e.position[2]+z*e.geometry.depth/2).project(h.camera),px=(p.x+1)*innerWidth/2,py=(1-p.y)*innerHeight/2;return{px,py,z:p.z,visible:p.z>-1&&p.z<1&&px>panel.right&&px<innerWidth&&py>header.bottom&&py<innerHeight};}));});assert.ok(framing.every(p=>p.visible),'The recovered board must be rendered in front of the camera and clear of the card: '+JSON.stringify(framing));receipts.push({profile:id,boardFraming:framing});
  }
  await play();const p=await probe();assert.equal(p.fov,60);
  if (id.startsWith('arduino')) {
   const orbit = await probeArduino();
   near(orbit.target, orbit.ball);
   assert.ok(orbit.camera[1] > 0 && Math.hypot(...orbit.camera.map((n,i)=>n-orbit.center[i])) > orbit.radius*.98);
   await page.waitForFunction(() => document.querySelector('[data-gx-ring-tokens]')?.getAttribute('aria-label') === '0 / 20 anneaux');
   await checkRingDisplay(id);
   if (id === 'arduino-level2') {
    await page.waitForFunction(() => window.__GRAPHYSX_HOST__.world.getEntityObject('arduino-human-1-flame').children[0].material.map.image?.width === 2048);
    const pixels = await page.evaluate(() => {
     const h = window.__GRAPHYSX_HOST__, a = window.__GRAPHYSX__, s = h.world.getEntityObject('arduino-human-1-flame').children[0];
     const before = s.material.map.offset.toArray();
     a.step(1/15);
     return { before, after: s.material.map.offset.toArray(), height: s.material.map.image.height };
    });
    assert.notDeepEqual(pixels.before,pixels.after);
    assert.equal(pixels.height,1792);
    await shot('arduino-flame-tokens-play');
    receipts.push({originalAtlasDecoded:true,animatedFlames:true,originalRingTokens:20});
   }
  } else {
   near(p.actual,p.expected);
   if(p.expectedTarget)near(p.target,p.expectedTarget);
  }
  if(id==='scene3d-suzanne1'){
   const before=await page.evaluate(()=>{const a=window.__GRAPHYSX__;return a.query({ids:[a.rules.get().subjectId]})[0].position;});
   await page.keyboard.down('ArrowUp');await page.evaluate(()=>window.__GRAPHYSX__.step(.3));await page.keyboard.up('ArrowUp');
   const moved=await page.evaluate(()=>{const a=window.__GRAPHYSX__;return a.query({ids:[a.rules.get().subjectId]})[0].position;});assert.ok(Math.hypot(...moved.map((n,i)=>n-before[i]))>.01,'Held real keyboard input moves the shared body');
   await page.keyboard.down('ArrowUp');await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.keyboard.up('ArrowUp');
   assert.match(await page.locator('.gx-bz-status').innerText(),/Time.*Score.*Lap.*Speed/);
   await page.keyboard.press('KeyC');const free=await probe();await page.mouse.move(1000,450);await page.mouse.down();await page.mouse.move(1100,500,{steps:4});await page.mouse.up();await drawStudio(page);assert.notDeepEqual((await probe()).actual,free.actual);await page.keyboard.press('KeyC');await drawStudio(page);near((await probe()).actual,p.expected);
   await shot(id+'-play');
   await page.click('.gx-bz-pause-toggle');await page.locator('[data-gx-pause-action="restart"]').click();await settle();assert.equal((await state()).phase,'menu');assert.equal((await state()).run.collected.length,0);await play();
   receipts.push({actualKeyboardMove:true,blurReleased:true,savedCameraAndFreeToggle:true,pauseRestartUsesSourceComposer:true});
  }
  if(id.startsWith('math')){assert.equal(await page.locator('.gx-bz-source-hud').count(),1);assert.equal((await state()).run.phase,'running');await page.evaluate(()=>window.__GRAPHYSX__.step(1));assert.equal((await state()).run.phase,'running');}
  if (id === 'math-cpp') assert.equal(await page.locator('.gx-ng-math-live').count(), 0);
  if (id === 'math-csharp') {
   const panel = page.locator('.gx-ng-math-live');
   for (const [label, key, expected] of [['A','a',.01],['B','b',.1],['C','c',1],['X · sans effet','xOffset',1]]) {
    await panel.getByLabel(label, {exact:true}).press('ArrowRight');
    const field = (await sceneDocument(page)).entities.find(e => e.id === 'native-molecules').formula;
    assert.equal(field[key], expected);
    assert.equal(field.m, 1);
   }
   await shot('math-live');
   await page.keyboard.press('c');
   assert.equal(await page.locator('.gx-bz-source-hud [aria-pressed]').getAttribute('aria-pressed'), 'true');
   await page.keyboard.down('ArrowUp');
   await page.waitForFunction(() => window.__GRAPHYSX_HOST__.camera.position.z > -249);
   await page.keyboard.up('ArrowUp');
   assert.equal(await panel.getByLabel('X · sans effet').inputValue(), '1');
   await page.keyboard.press('c');
   await page.keyboard.press('n');
   await page.waitForFunction(() => document.querySelector('[aria-label="Paramètre source a"]').value === '0.01');
   assert.equal(await panel.count(), 0);
   receipts.push({mathLiveSliders:true,mathMenuSynced:true});
  }
  if (id.startsWith('scene3d')) {
   await probeAirplaneFlight(id + '-airplane');
   await probeSuzanneMouseDrive(id + '-mouse-drive');
   await probeSuzanneTrace(id + '-last-lap-trace');
  }
  if (id.startsWith('arduino')) {
   await page.keyboard.press('n');
   await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.phase==='menu');
   await settle();
   assert.equal(await page.locator('.gx-bz-arduino').count(),0);
  } else if (id !== 'math-csharp') await page.click('[data-ng-menu]');
  await drawStudio(page);assert.equal((await state()).phase,'menu');
  if (id.startsWith('scene3d')) assert.deepEqual((await state()).run.lastLapTrace, { lap: 1, samples: 4, visible: false });
  receipts.push({profile:id,completion:d.rules.completion,camera:p.actual,sourceFov:p.fov});
 }
 assert.equal(await page.evaluate(()=>localStorage.getItem('graphysx-agent-level-library-v1')),originalLibrary,'Choosing native profiles must never overwrite personal levels');
 await open('scene3d-suzanne1');await play();
 await page.waitForFunction(() => window.__GRAPHYSX_HOST__.audio.playingCount === 2);
 const hostExtras = await page.evaluate(() => {
  const {api, world} = window.__GRAPHYSX_HOST__;
  const document = api.exportDocument();
  const finish = world.getEntityObject('scene3d-finish-text');
  let finishTriangles = 0;
  finish.traverse(mesh => {
   if (mesh.isMesh) finishTriangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  });
  const flames = api.query({tag: 'scene3d-human-flame'});
  return {
   finishTriangles, people: api.query({tag: 'scene3d-human'}).length,
   attachedFlames: flames.filter(flame => world.getEntityObject(flame.id).parent === world.getEntityObject(flame.parentId)).length,
   planets: api.query({tag: 'scene3d-planets'}).length,
   liveScore: api.query({tag:'scene3d-score-playback'}).length,
   storedPlayback: document.entities.some(entity => entity.tags?.includes('scene3d-score-playback')),
  };
 });
 assert.deepEqual(hostExtras, {finishTriangles:1244, people:10, attachedFlames:10, planets:5, liveScore:2, storedPlayback:false});
 await page.keyboard.press('Escape');
 assert.ok(await page.evaluate(() => window.__GRAPHYSX__.query({tag:'scene3d-score-playback'}).every(entity => !entity.visible)));
 await page.keyboard.press('Escape');
 assert.ok(await page.evaluate(() => window.__GRAPHYSX__.query({tag:'scene3d-score-playback'}).every(entity => entity.visible)));
 receipts.push({scene3dHostExtras: hostExtras, pauseMutesScore: true});
 await page.evaluate(()=>{
  const api=window.__GRAPHYSX__,host=window.__GRAPHYSX_HOST__,id=api.rules.get().subjectId;
  host.world.applyHostPoses([{id,position:[200,20,200],quaternion:[0,0,0,1]}]);
  api.steer(id,{headingDegrees:90});api.pause(false);
 });
 await page.keyboard.press('KeyB');
 const shotReceipt=await page.evaluate(()=>{
  const api=window.__GRAPHYSX__,before=api.query({tag:'scene3d-projectile'})[0];
  if(!before)throw Error('Scene3D launch is missing');
  api.pause(true);api.step(.1);
  const after=api.query({ids:[before.id]})[0];
  return {ephemeral:before.ephemeral,travel:after.position[0]-before.position[0],saved:api.exportDocument().entities.some(entity=>entity.id===before.id)};
 });
 assert.equal(shotReceipt.ephemeral,true);assert.ok(shotReceipt.travel>.1);assert.equal(shotReceipt.saved,false);
 await page.evaluate(()=>window.__GRAPHYSX__.step(17));
 await page.waitForFunction(()=>window.__GRAPHYSX__.query({tag:'scene3d-projectile'}).length===0);
 assert.equal((await state()).authored,false);receipts.push({sourceProjectile:shotReceipt,expires:true});
 // The projectile test leaves the ball falling beyond the board for 17 seconds.
 // Host pose writes preserve velocity, so start the pickup test from a stopped spawn.
 const respawn = await page.evaluate(() => {
   const api = window.__GRAPHYSX__, id = api.rules.get().subjectId;
   const velocity = () => api.query({ ids: [id] })[0].physics.linearVelocity;
   const before = velocity();
   const reset = api.rules.reset();
   if (!reset.ok) throw Error(reset.error);
   return { before, after: velocity() };
 });
 assert.deepEqual(respawn.after, [0, 0, 0]);
 receipts.push({ projectileTestRespawn: respawn });
 const finishScene3d = () => page.evaluate(() => {
   const api = window.__GRAPHYSX__, world = window.__GRAPHYSX_HOST__.world;
   const id = api.rules.get().subjectId, rings = api.query({tag:'collectible'});
   for (const ring of [rings[0], rings[14]]) {
     for (const position of [[200, 50, 200], ring.position]) {
       world.applyHostPoses([{id, position, quaternion:[0, 0, 0, 1]}]);
       api.step(.05);
     }
   }
   return api.rules.status();
 });
 const liveWon = await finishScene3d();
 assert.equal(liveWon.phase, 'complete');
 assert.equal((await state()).authored, false);
 const results = page.getByRole('dialog', { name: 'Résultats de la course' });
 assert.match(await results.locator('.gx-bz-win-sub').innerText(), /2 \/ 15 anneaux/);
 await page.waitForFunction(() => window.__GRAPHYSX_HOST__.audio.playingCount === 0);
 const next = results.getByRole('button', { name: 'Niveau suivant' });
 await next.focus();
 await page.keyboard.press('Shift+Tab');
 assert.equal(await results.getByRole('button', { name: 'Menu principal' }).evaluate(el => document.activeElement === el), true);
 await next.click();
 await settle();
 assert.equal((await state()).selected, 'scene3d-suzanne2');
 await play();
 assert.equal((await finishScene3d()).phase, 'complete');
 await results.getByRole('button', { name: 'Menu principal' }).click();
 await settle();
 assert.equal((await state()).phase, 'menu');
 assert.equal((await state()).run.collected.length, 0);
 assert.equal(await page.locator('[data-ng-profile]').evaluate(el => document.activeElement === el), true);
 receipts.push({sourceNextLevel:true, sourceMainMenu:true, dialogKeyboard:true, liveBodyTriggerProbe:true});
 await open('scene3d-suzanne1');await play();await page.locator('[data-gx-source-studio]').click();await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.equal(await page.locator('.gx-native-games').count(),0);assert.equal((await sceneDocument(page)).id,'native-gameplay-scene3d-suzanne1');receipts.push({sharedHudStudioDisposesApplication:true});
 await open('arduino-level1');await play();const csharpRules=await page.evaluate(()=>window.__GRAPHYSX__.rules.get());
 assert.equal((await cross('arduino-ring-01')).collected.length,1);
 await page.waitForFunction(() => document.querySelector('[data-gx-ring-tokens] img')?.src.endsWith('/ZTokenPicked.png'));
 for(let i=0;i<4;i++){
  await cross(csharpRules.checkpoints[0].triggerId);const run=await cross(csharpRules.finish.triggerId);
  assert.equal(run.lap,i+1);assert.equal(run.phase,'running');assert.ok(run.lastLap.score>0);
 }
 await page.waitForFunction(()=>document.querySelector('.gx-bz-status')?.textContent.includes('Lap : 4'));
 assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.world.getEntityObject('ballz-lap-display').visible),false);
 await shot('csharp-four-laps');
 const rescue = await page.evaluate(() => {
  const a = window.__GRAPHYSX__, h = window.__GRAPHYSX_HOST__, r = a.rules.get();
  h.world.applyHostPoses([{ id:r.subjectId, position:[60,r.rescue.belowY-.5,-20], quaternion:[0,0,0,1] }]);
  a.step(.3);
  const active = a.rules.status().rescue.active;
  for (let i=0;i<240 && a.rules.status().rescue.active;i++) a.step(1/60);
  return { active, status:a.rules.status(), position:a.query({ids:[r.subjectId]})[0].position };
 });
 near(rescue.position,csharpRules.spawn.position);
 assert.equal(rescue.active,true);
 assert.deepEqual(rescue.status.rescue,{active:false,completed:1});
 assert.equal(rescue.status.lap,4);assert.equal(rescue.status.collected.length,1);
 receipts.push({csharpContinuousLaps:4,modernCounterHidden:true,sourceHudLap:4,flightCatch:true,runPreserved:true});
 await open('unity-ballz18');await page.click('[data-ng-play]');
 const countdown=[];for(const digit of ['3','2','1','GO!']){await page.waitForFunction(digit=>document.querySelector('.gx-bz-count-digit')?.textContent===digit,digit);countdown.push(digit);}
 await page.evaluate(()=>window.__GRAPHYSX__.pause(true));assert.ok((await state()).run.elapsedSeconds<1);receipts.push({nativeCountdown:countdown,sourceScheduleSeconds:[.5,1.5,2.5,3.5]});
 const unity=await(await page.request.get(new URL('/assets/ports/archive-ballz18.json',base).href)).json();const native=(await sceneDocument(page)).entities.find(e=>e.id==='ballz18-finish');near(native.transform.position,unity.source.finish.position);near(native.transform.scale,unity.source.finish.scale);
 const gates=await page.evaluate(()=>window.__GRAPHYSX__.rules.get());
 for(let i=0;i<4;i++){await cross(gates.checkpoints[0].triggerId);const run=await cross(gates.finish.triggerId);assert.equal(run.lap,i+1);assert.equal(run.phase,'running');}
 assert.match(await page.locator('.gx-bz-status').innerText(),/Dernier tour/);await shot('unity-four-laps');receipts.push({realUnityTriggers:true,continuousLaps:4});
 await open('scene3d-suzanne2');await play();const rings=await page.evaluate(()=>window.__GRAPHYSX__.query({tag:'collectible'}).map(e=>e.id));assert.equal(rings.length,15);
 assert.equal((await cross(rings[0])).phase,'running');const won=await cross(rings[14]);assert.equal(won.collected.length,2);assert.equal(won.phase,'complete');assert.equal(won.lap,0);
 await page.locator('.gx-bz-win').waitFor();assert.match(await page.locator('.gx-bz-win-sub').innerText(),/2 \/ 15 anneaux/);await shot('suzanne-two-rings');
 await page.locator('.gx-bz-win-again').click();await settle();assert.equal((await state()).phase,'menu');assert.equal((await state()).run.collected.length,2);assert.equal((await state()).authored,true);receipts.push({authoredTriggerProbePreservedByReplay:true});
 await open('scene3d-suzanne2');
 // Named edit, ordinary Studio controls, exact committed browser data, new Chromium process.
 await page.click('[data-ng-studio]');await enterCompleteStudio(page);
 const inspector=page.locator('[data-gx-game-rules]');await inspector.waitFor();await inspector.getByLabel('Anneaux à collecter',{exact:true}).fill('3');await inspector.getByLabel('Champ de vision du jeu',{exact:true}).fill('72');await inspector.getByRole('button',{name:'Appliquer règles et caméra',exact:true}).click();
 const traceOption = inspector.getByRole('checkbox', { name: 'Trace du dernier tour', exact: true });
 assert.equal(await traceOption.isChecked(), true);
 await traceOption.uncheck();
 await inspector.getByRole('button', { name: 'Appliquer règles et caméra', exact: true }).click();
 assert.equal((await sceneDocument(page)).rules.presentation.lastLapTrace, false);
 await traceOption.check();
 await inspector.getByRole('button', { name: 'Appliquer règles et caméra', exact: true }).click();
 const edited=await sceneDocument(page);await fs.writeFile(path.join(output,'native-gameplay-edited-scene.json'),JSON.stringify(edited));assert.equal(edited.rules.collectibles.targetCount,3);assert.equal(edited.rules.presentation.camera.fov,72);assert.equal(edited.rules.presentation.lastLapTrace,true);
 await page.locator('.gx-ed-toolbar').getByRole('button',{name:'Mode simple',exact:true}).click();await namedSave(page,'Mes règles Suzanne');assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,'Mes règles Suzanne'))),canonicalScene(edited));await shot('studio-saved');const savedUrl=page.url();
 await context.close();context=await launchPersistentSmokeContext(profile,{viewport:{width:1280,height:900},reducedMotion:'reduce'});await attach();await page.goto(savedUrl);await page.locator('.gx-studio-simple:not([hidden])').waitFor();await page.waitForFunction(()=>window.__GRAPHYSX__?.exportDocument().id==='native-gameplay-scene3d-suzanne2');await page.evaluate(()=>{window.__GRAPHYSX__.pause(true);window.__GRAPHYSX_HOST__.setRenderOnDemand(true);});const cold=await sceneDocument(page);await fs.writeFile(path.join(output,'native-gameplay-cold-scene.json'),JSON.stringify(cold));assert.deepEqual(canonicalScene(cold),canonicalScene(edited));
 await page.click('[data-studio-action=test]');await page.locator('.gx-bz-source-hud').waitFor();await page.evaluate(()=>window.__GRAPHYSX__.pause(true));await drawStudio(page);assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.camera.fov),72);assert.match(await page.locator('.gx-bz-hint').innerText(),/3 anneaux/);await shot('studio-cold-test');
 await probeAirplaneFlight('studio-cold-airplane');
 await probeSuzanneMouseDrive('studio-cold-mouse-drive');
 await probeSuzanneTrace('studio-cold-last-lap-trace');
 await page.locator('[data-gx-source-studio]').click();await page.locator('.gx-studio-simple:not([hidden])').waitFor();
 assert.equal(await page.evaluate(() => window.__GRAPHYSX__.rules.status().lastLapTrace.visible), false);
 receipts.push({exactAuthoredSave:true,newBrowserProcess:true,sourceHudAndCameraFromSavedDocument:true,lastLapTraceStudioOption:true});
 for (const level of [1,2,3]) {
 const profileId = 'arduino-level'+level;
 await open(profileId);
 await page.click('[data-ng-studio]');
 await enterCompleteStudio(page);
 const arduinoInspector = page.locator('[data-gx-game-rules]');
 await arduinoInspector.getByLabel('Champ de vision du jeu',{exact:true}).fill('68');
 await arduinoInspector.getByRole('button',{name:'Appliquer règles et caméra',exact:true}).click();
 const arduinoSaved = await sceneDocument(page);
 assert.equal(arduinoSaved.rules.presentation.camera.fov,68);
 assert.equal(arduinoSaved.rules.presentation.camera.mode,'arena-orbit');
 assert.equal(arduinoSaved.entities.filter(e=>e.billboardCycle==='tv3d-fire').length,level===2?10:0);
 await page.locator('.gx-ed-toolbar').getByRole('button',{name:'Mode simple',exact:true}).click();
 await namedSave(page,'BallZ 2017 · Caméra '+level);
 const arduinoUrl = page.url();
 await context.close();
 context = await launchPersistentSmokeContext(profile,{viewport:{width:1280,height:900},reducedMotion:'reduce'});
 await attach();
 await page.goto(arduinoUrl);
 await page.locator('.gx-studio-simple:not([hidden])').waitFor();
 await page.waitForFunction(id=>window.__GRAPHYSX__?.exportDocument().id==='native-gameplay-'+id,profileId);
 assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(arduinoSaved));
 await page.click('[data-studio-action=test]');
 await page.locator('[data-gx-ring-tokens]').waitFor();
 await page.evaluate(()=>{window.__GRAPHYSX__.pause(true);window.__GRAPHYSX_HOST__.setRenderOnDemand(true);});
 await drawStudio(page);
 assert.equal((await probe()).fov,68);
 const coldOrbit = await probeArduino();
 near(coldOrbit.target,coldOrbit.ball);
 await checkRingDisplay(profileId+'-cold');
 await shot('arduino-cold-test-'+level);
 const coldRules = arduinoSaved.rules;
 assert.equal((await cross(coldRules.finish.triggerId)).lap,0);
 await cross(coldRules.checkpoints[0].triggerId);
 const emptyLap = await cross(coldRules.finish.triggerId);
 assert.equal(emptyLap.lastLap.score,0);
 assert.equal(emptyLap.phase,'running');
 await cross('arduino-ring-01');
 await cross(coldRules.checkpoints[0].triggerId);
 const scoredLap = await cross(coldRules.finish.triggerId);
 assert.ok(scoredLap.lastLap.score>0 && scoredLap.lap===2);
 receipts.push({profile:profileId,arduinoColdSave:true,sourceOrbit:true,editedFov:68,emptyLap:0,score:scoredLap.lastLap.score});
 }
 for (const [width,height] of [[320,760],[844,390]]) {
  await page.setViewportSize({width,height});
  await open('arduino-level1');
  await reach(['[data-ng-arena]']);
  await page.click('[data-ng-arena]');
  await page.locator('.gx-bz-arduino').waitFor();
  await page.selectOption('.gx-bz-control-mode','touch');
  await reach(['[data-ng-menu]','.gx-bz-touch-up','.gx-bz-touch-jump']);
  await checkRingDisplay('arduino-level1-touch');
  await shot('arduino-touch-'+width);
  await page.selectOption('.gx-bz-control-mode','auto');
 }
 await page.setViewportSize({width:1280,height:900});
 await open('math-csharp');await page.getByLabel('Paramètre source c',{exact:true}).fill('10');await page.getByLabel('Paramètre source c',{exact:true}).press('Tab');assert.equal((await sceneDocument(page)).entities.find(e=>e.id==='native-molecules').formula.c,10);await page.click('[data-ng-studio]');await enterCompleteStudio(page);await page.locator('.gx-ed-row').filter({has:page.locator('.gx-ed-row-id',{hasText:/^native-molecules$/})}).click();await page.getByLabel('Studio formule a',{exact:true}).fill('.01');await page.getByLabel('Studio formule a',{exact:true}).press('Tab');assert.equal((await sceneDocument(page)).entities.find(e=>e.id==='native-molecules').formula.a,.01);await shot('formula-studio');
 const mathDocument=await sceneDocument(page);await page.locator('.gx-ed-toolbar').getByRole('button',{name:'Mode simple',exact:true}).click();await namedSave(page,'Mes molécules sources');assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,'Mes molécules sources'))),canonicalScene(mathDocument));const mathUrl=page.url();await context.close();context=await launchPersistentSmokeContext(profile,{viewport:{width:1280,height:900},reducedMotion:'reduce'});await attach();await page.goto(mathUrl);await page.locator('.gx-studio-simple:not([hidden])').waitFor();await page.waitForFunction(()=>window.__GRAPHYSX__?.exportDocument().id==='native-gameplay-math-csharp');await page.evaluate(()=>{window.__GRAPHYSX__.pause(true);window.__GRAPHYSX_HOST__.setRenderOnDemand(true);});assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(mathDocument));await page.click('[data-studio-action=test]');await page.locator('[data-gx-source-studio]').waitFor();await drawStudio(page);near((await probe()).actual,mathDocument.rules.presentation.camera.position);await shot('math-cold-test');await page.locator('[data-gx-source-studio]').click();await page.locator('.gx-studio-simple:not([hidden])').waitFor();receipts.push({nativeFormulaExactSave:true,newBrowserProcess:true,nonPlayerStudioTest:true});
 await page.setViewportSize({width:390,height:844});await open('scene3d-suzanne1');await flightOverview('mobile-flight-overview');
 for(const [width,height]of [[1280,900],[390,844],[320,760],[844,390]]){await page.setViewportSize({width,height});await open('math-cpp');await reach(['[data-ng-home]','[data-ng-studio]','[data-ng-profile]','[data-ng-play]','[data-ng-frame]']);await page.locator('.gx-ng-card').evaluate(e=>e.scrollTop=0);await shot('responsive-'+width);await play();await reach(['[data-ng-menu]','[data-gx-source-studio]']);await shot('responsive-play-'+width);receipts.push({viewport:[width,height],reachable:true});}
 assert.deepEqual(errors,[]);assert.equal(renderedPixelProbes.length,5);await fs.writeFile(path.join(output,'native-gameplay.json'),JSON.stringify({passed:true,base,errors,receipts,captures,renderedPixelProbes},null,2));console.log('PASS eight source profiles, actual inputs/cameras/triggers, Studio edits and exact cold save, four viewports and rendered gradient pixels');
}catch(error){if(page&&!page.isClosed()){await page.screenshot({path:path.join(output,'native-gameplay-failure.png')}).catch(()=>{});await fs.writeFile(path.join(output,'native-gameplay-failure-state.json'),JSON.stringify(await state().catch(()=>null),null,2));}throw error;}finally{await context?.close();}
