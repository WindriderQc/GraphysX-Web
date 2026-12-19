// Keep the licensed engine, source meshes, build and full traces outside the Web tree.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { decodeTvmGeometry } from "./impreza-source.mjs";

const [mode, root, scratch] = process.argv.slice(2);
assert.ok(["--prepare","--capture","--check"].includes(mode) && root && scratch,
  "Usage: --prepare|--capture|--check <archive> <scratch>");
const bytes = name => readFile(path.join(root, name));
const hash = buffer => createHash("sha256").update(buffer).digest("hex");
const cases = await readFile(new URL("fixtures/suzanne-extremes.txt",import.meta.url),"utf8");
const xyz = "Archive/bckup/BallZ2015.bckup/Media/Airplane/AirplaneLP.TVM";
const files = [
  xyz, "GraphysX (2016)/GraphysX.sln", "Scene3D/Scene3D.vcxproj", "Archive/Newton.bckup/VS_2013/newton.vcxproj",
  "Scene3D/GamePlayScreen.cpp", "GraphysX (2016)/PhysGeom.cpp",
  ...["Scene.cpp","PhysGeom.cpp","GraphysXdef.h","DynamicMesh.cpp","ZombieKiller.cpp"].map(s=>"GraphysX_1/"+s),
  ...["physics/dgBody.cpp","physics/dgDynamicBody.h","meshUtil/dgMeshEffect1.cpp","newton/Newton.cpp","newton/Newton.h"]
    .map(s=>"Archive/Newton.bckup/source/"+s),
];
const sources = await Promise.all(files.map(async path => ({path,sha256:hash(await bytes(path))})));
const legacy = JSON.parse(await readFile(new URL("../src/content/suzanne-airframe.json",import.meta.url)));
assert.equal(sources[0].sha256, legacy.native.modelSha256);
const mesh = decodeTvmGeometry(await bytes(xyz), xyz);
assert.deepEqual([mesh.vertexCount, mesh.triangleCount],[5367,9202]);
const vectors = {
  vertices: mesh.positions,
  faces: mesh.indices.flatMap(i=>mesh.positions.slice(i*3,i*3+3)),
};
const inputs = {};
for (const [key,values] of Object.entries(vectors)) {
  const data = Buffer.from(new Float32Array(values).buffer);
  inputs[key] = hash(data);
  const file = path.join(scratch,key+".bin");
  if (mode === "--prepare") await writeFile(file, data);
  else assert.equal(hash(await readFile(file)), inputs[key]);
}
if (mode === "--prepare") {
  await writeFile(path.join(scratch,"cases.txt"),cases);
  process.exit(0);
}
if (process.argv.includes("--landing")) {
  const landing = JSON.parse(await readFile(new URL("fixtures/suzanne-landing.json",import.meta.url)));
  const chain = await readFile(path.join(scratch,"chain.txt"),"utf8");
  assert.equal(hash(chain),landing.sha256);
  const rows = chain.trim().split(/\r?\n/).slice(1).map(line=>line.split(" ").slice(0,11).map(Number));
  assert.equal(rows.length,301);
  assert.deepEqual(landing.samples.map(([tick])=>rows[tick]),landing.samples);
}
const specs = cases.trim().split(/\r?\n/).map(line => {
  const [name,...params] = line.split(" ");
  const [kind,x,y,z,vx,vy,vz,spin,planeSpin] = params.map(Number);
  return {name,target:["airframe","wall","floor","aircraft-floor"][kind],start:[x,y,z],velocity:[vx,vy,vz],spin,planeSpin};
});
function parse(text) {
  const positions = [], indices = [], lookup = new Map(), rows = [];
  let row, faces = 0;
  for (const line of text.trim().split(/\r?\n/)) {
    const [key,...data] = line.split(" ");
    if (key === "face") {
      faces++;
      const face = [];
      for (let i=0;i<data.length;i+=3) {
        const xyz = data.slice(i,i+3).map(Number), id = xyz.join(",");
        if (!lookup.has(id)) { lookup.set(id,positions.length/3); positions.push(...xyz); }
        face.push(lookup.get(id));
      }
      for (let j=2;j<face.length;j++) indices.push(face[0],face[j-1],face[j]);
    } else if (key === "case") {
      const spec = specs[rows.length];
      assert.equal(data[0],spec.name);
      assert.ok(data.slice(1).every(v=>Math.abs(Number(v)-Math.PI/4)<1e-6));
      row = { ...spec, samples:[] };
      rows.push(row);
    } else {
      const values = data.map(Number);
      assert.equal(values.length,19);
      assert.ok(values.every(Number.isFinite));
      assert.equal(+key,row.samples.length);
      row.samples.push(values);
    }
  }
  assert.equal(rows.length,specs.length);
  return {hull:{positions,indices},faces,rows};
}
const trace = await readFile(path.join(scratch,"traces.txt"),"utf8");
const control = await readFile(path.join(scratch,"control.txt"),"utf8");
const {hull,faces,rows} = parse(trace), cloud = parse(control);
assert.deepEqual([faces,hull.positions.length,hull.indices.length],[16,33,54]);
assert.equal(cloud.faces,faces);
let maxDelta = 0;
const probes = rows.map(({samples,...spec},i) => {
  assert.equal(samples.length,73);
  const init = samples[0];
  for (const [j,n] of [...spec.start,...spec.velocity].entries()) assert.ok(Math.abs(init[j+1]-n)<1e-5);
  assert.equal(init[8],spec.spin);
  assert.equal(init[17],spec.planeSpin);
  samples.forEach((row,t) => row.forEach((v,k) => {
    maxDelta = Math.max(maxDelta, Math.abs(v-cloud.rows[i].samples[t][k]));
  }));
  const hit = samples.findIndex(r=>r[0]>0);
  const state = samples[hit>0 ? hit : 1];
  const body = start => ({velocity:state.slice(start,start+3),omega:state.slice(start+3,start+6)});
  return {...spec,hit:hit>0?hit:null, moving:body(4), ...(spec.target==="airframe" && {aircraft:body(13)})};
});
assert.ok(maxDelta<.01);
const native = {version:314,shape:"triangle-hull",tolerance:.05,faceCount:faces,modelSha256:sources[0].sha256,
  position:[5,5,5],mass:2,inertia:.7*2*2/12,elasticity:.4,kineticFriction:.5};
const evidence = {revision:"f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25",sources,inputs,
  build:"Newton.bckup GCC 13.3.0 x86_64 POSIX float32 -O1 SSE4.1, one solver thread",
  hz:60,floorGravity:9.81,frames:72,trace:hash(trace),control:hash(control),maxDelta,probes};
for(const [file,obj] of [["../src/content/suzanne-airframe-faces.json",{native,hull}],["fixtures/suzanne-extremes.json",evidence]]) {
  const url = new URL(file,import.meta.url);
  if (mode==="--capture") await writeFile(url,JSON.stringify(obj,null,2)+"\n");
  else assert.deepEqual(JSON.parse(await readFile(url)),obj);
}
console.log(JSON.stringify({cases:probes.length,faces,vertices:hull.positions.length/3,maxDelta}));
