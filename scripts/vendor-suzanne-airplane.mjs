import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const fixtures = 'scripts/fixtures/suzanne-airplane';
const output = 'src/content/suzanne-airplane.json';
const read = file => fs.readFile(path.join(root, file));
const json = async file => JSON.parse(await read(file));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const archive = process.argv.find(arg => arg.startsWith('--archive='))?.slice(10) ?? 'C:/Users/Yanik/codes/GraphysX';
const stockRoom = process.argv.find(arg => arg.startsWith('--stockroom='))?.slice(12) ?? 'E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom';
const stockRoomFixture = fixtures + '/stockroom-spline.txt';
const stockRoomProof = {
  path: 'StockRoom/Spline.xml',
  bytes: 296,
  sha256: '96498143b98192308b8c1b464e532693d4d1b9515df564079731d918f2e34c89',
};
const readStockRoomSpline = () => fs.readFile(path.join(stockRoom, 'Spline.xml'));
const verifyBytes = (bytes, proof) => {
  assert.equal(bytes.length, proof.bytes, proof.path);
  assert.equal(sha256(bytes), proof.sha256, proof.path);
};

const flightFiles = {
  'spline.txt': 'Archive/bckup/BallZ2015.bckup/Media/Spline.xml',
  'mesh-revival.txt': 'GraphysX_1/MeshPrimitive.cpp',
  'mesh-2016.txt': 'GraphysX (2016)/MeshPrimitive.cpp',
  'xml-loader.txt': 'Scene3D/Tools.cpp',
  'path-api.txt': 'Archive/GNet/Deps/Include/TV3D65/CTVMesh.h',
};
const sourcePath = 'Scene3D/GamePlayScreen.cpp';
const planePath = 'Archive/bckup/BallZ2015.bckup/Media/Airplane/AirplaneLP.TVM';

if (process.argv.includes('--capture')) {
  const stockRoomBytes = await readStockRoomSpline();
  verifyBytes(stockRoomBytes, stockRoomProof);
  await fs.mkdir(path.join(root, fixtures), { recursive: true });
  for (const [name, file] of Object.entries(flightFiles)) {
    await fs.writeFile(path.join(root, fixtures, name), await fs.readFile(path.join(archive, file)));
  }
  await fs.writeFile(path.join(root, stockRoomFixture), stockRoomBytes);
}

const oldEvidence = await json('scripts/fixtures/native-gameplay/sources.json');
const bindings = oldEvidence.find(proof => proof.path === sourcePath);
assert.ok(bindings);
const gameplay = await read('scripts/fixtures/native-gameplay/' + bindings.fixture);
assert.equal(sha256(gameplay), bindings.sha256);

const evidence = await json('scripts/fixtures/prototypes/sources.json');
const pin = file => {
  const proof = evidence.sourceFiles.find(entry => entry.root === 'archive' && entry.path === file);
  assert.ok(proof, file);
  return { path: proof.path, bytes: proof.bytes, sha256: proof.sha256 };
};
const pins = [{ path: bindings.path, bytes: bindings.bytes, sha256: bindings.sha256 }, pin(planePath)];
const contents = {};
for (const [name, file] of Object.entries(flightFiles)) {
  const bytes = await read(fixtures + '/' + name);
  contents[name] = bytes.toString('utf8');
  pins.push({ path: file, bytes: bytes.length, sha256: sha256(bytes) });
}
assert.deepEqual(pins.find(proof => proof.path === flightFiles['spline.txt']), pin(flightFiles['spline.txt']));

const block = gameplay.toString('utf8').match(/STEntityParam stPlane;([\s\S]*?)STEntityParam stHuman;/)?.[1];
assert.ok(block, 'Scene3D flight binding');
const tuple = property => {
  const match = block.match(new RegExp('stPlane\\.' + property + ' = \\{ ([\\d., -]+) \\};'));
  assert.ok(match, property);
  return match[1].split(',').map(Number);
};
const nativeSpeed = Number(block.match(/stPlane\.speed\s*=\s*(\d+(?:\.\d+)?);/)?.[1]);
const nativeMass = Number(block.match(/stPlane\.masse\s*=\s*(\d+(?:\.\d+)?)f;/)?.[1]);
assert.equal(nativeSpeed, 5);
assert.equal(nativeMass, 2);
assert.match(block, /stPlane\.name = "\.\.\\\\StockRoom\\\\Airplane\\\\AirplaneLP\.TVM"/);
assert.match(block, /airplane = m_graphysX->pActiveScene->addDynamicMesh\(stPlane\);/);
assert.match(block, /Tools::XmlSplineRead\("\.\.\\\\StockRoom\\\\Spline\.xml"\)/);
assert.match(block, /airplane->setFollowSpline\(spline, true\);/);
assert.match(block, /add3DSpline\(spline, true\)/);
for (const file of ['mesh-revival.txt', 'mesh-2016.txt']) {
  assert.match(contents[file], /path\.SetPathType\(cTV_PATH_SPLINE\)[\s\S]+?path\.EnableLooping\(looping\)[\s\S]+?mesh->SetPath\(&path\)[\s\S]+?mesh->SetPathSpeed\(stParam\.speed, true\)/);
}
assert.match(contents['path-api.txt'], /SetPathSpeed\(float fSpeed, bool bConstantSpeed = false\)/);
const loader = contents['xml-loader.txt'].match(/XmlSplineRead\(std::string filename\)([\s\S]+?)void XmlSplineAddNode/)?.[1];
assert.ok(loader);
for (const axis of 'xyz') assert.ok(loader.includes('vec.' + axis + ' = (float)atof(elem->Attribute("' + axis + '"));'));
const readPoints = xml => [...xml.matchAll(/<point x="(-?\d+)"\s+y="(-?\d+)"\s+z="(-?\d+)"\s*\/>/g)]
  .map(match => match.slice(1).map(Number));
const ballZ2015Points = readPoints(contents['spline.txt']);
assert.deepEqual(ballZ2015Points, evidence.points);
const stockRoomBytes = await read(stockRoomFixture);
verifyBytes(stockRoomBytes, stockRoomProof);
pins.push(stockRoomProof);
const points = readPoints(stockRoomBytes.toString('utf8'));
assert.equal(points.length, 7);
assert.equal(points.length, ballZ2015Points.length);
assert.deepEqual(points.slice(0, -1), ballZ2015Points.slice(0, -1));
assert.notDeepEqual(points.at(-1), ballZ2015Points.at(-1));
const changedPoint = { number: points.length, ballZ2015: ballZ2015Points.at(-1), stockRoom: points.at(-1) };

const tv3d = await json(fixtures + '/tv3d-motion.json');
assert.equal(tv3d.schema, 'graphysx.tv3d-stockroom-flight-probe/v1');
assert.equal(tv3d.splineSha256, stockRoomProof.sha256);
assert.equal(tv3d.clock.nominalUnitsPerSecond, nativeSpeed);
assert.equal(tv3d.clock.millisecondsPerSecond, 1000);
assert.deepEqual(tv3d.path, { basis: 'uniform-catmull-rom', tension: 0.5, nodeLookAhead: 0.1 });
const { path: libraryPath, bytes: libraryBytes, sha256: librarySha256 } = tv3d.library;
pins.push({ path: libraryPath, bytes: libraryBytes, sha256: librarySha256 });

const prototype = await json('public/assets/ports/archive-prototypes.json');
const model = prototype.models.plane;
const mesh = await json('public' + model.url);
assert.equal(mesh.sourceSha256, pin(planePath).sha256);
assert.equal(mesh.vertexCount, 5367);
assert.equal(mesh.triangleCount, 9202);

if (process.argv.includes('--audit-source')) {
  for (const proof of pins) {
    const bytes = proof === stockRoomProof ? await readStockRoomSpline() : await fs.readFile(path.join(archive, proof.path));
    verifyBytes(bytes, proof);
  }
}
const result = {
  schema: 'graphysx.suzanne-airplane/v1',
  model,
  points,
  native: {
    speed: nativeSpeed, mass: nativeMass, spawn: tuple('pos'), scale: tuple('scale'), loop: true, constantSpeed: true,
    tension: tv3d.path.tension, lookAheadNodes: tv3d.path.nodeLookAhead,
  },
  sources: pins,
  pathBinding: {
    referenced: '../StockRoom/Spline.xml',
    resolved: stockRoomProof.path,
    ballZ2015: flightFiles['spline.txt'],
    changedPoint,
    exactRuntimeFileEstablished: true,
  },
};
const encoded = JSON.stringify(result, null, 2) + '\n';
if (process.argv.includes('--check')) {
  assert.equal((await read(output)).toString('utf8').replace(/\r\n/g, '\n'), encoded);
} else {
  await fs.writeFile(path.join(root, output), encoded);
}
console.log(JSON.stringify({ passed: true, files: pins.length, points: points.length, changedPoint, nativeSpeed, modelSha256: mesh.sourceSha256 }));
