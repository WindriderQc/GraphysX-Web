// Read-only archive conversion. Re-run with --check to verify every published byte.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodePark, matchSurface, bakeFloor } from "./motor-park-dbo.mjs";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { decodeImprezaTvm, meshBounds, sourceSha256, webTvmMesh } from "./impreza-source.mjs";

const check = process.argv.includes("--check");
const archive = resolve(process.argv.find(x => x.startsWith("--archive="))?.slice(10) ?? "../GraphysX");
const folder = "Yanik C++ BCKUP/Media/Models/cars/";
const sources = {}, parts = {}, wheels = {};
function read(file) {
  const bytes = readFileSync(resolve(archive, folder + file));
  sources[file] = sourceSha256(bytes);
  return bytes;
}
function emit(path, bytes) {
  if (!check) return writeFileSync(path, bytes);
  // Only the tracked source manifest uses Git's platform-specific line endings.
  const file = readFileSync(path);
  const stored = path === "src/content/motor-park.json" ? Buffer.from(file.toString("utf8").replace(/\r\n/g, "\n")) : file;
  assert.equal(sourceSha256(stored), sourceSha256(bytes), path);
}
function publish(key, label, file, mesh, extra = {}) {
  const {positions, indices, normals, uvs, groups, materials} = mesh;
  assert.equal(positions.length, normals.length);
  assert.ok(!uvs || uvs.length * 3 === positions.length * 2);
  assert.ok([...positions, ...normals, ...uvs ?? []].every(Number.isFinite));
  assert.ok(indices.every(n => Number.isInteger(n) && n >= 0 && n * 3 < positions.length));
  assert.equal(groups.reduce((n,g) => n + g.count, 0), indices.length);
  const id = "archive-park-" + key + "-v1";
  const path = "public/assets/ports/" + id + ".json";
  const payload = {catalog:{label, category:file.endsWith(".obj") ? "port" : "vehicle"},
    provenance:{archiveSource:folder + file, sourceSha256:sources[file], ...extra},
    meshes:[{name:label, positions, indices, normals, uvs, groups, materials}]};
  const bytes = Buffer.from(JSON.stringify(payload));
  parts[key] = {id, file, triangles:indices.length / 3, vertices:positions.length / 3, sha256:sourceSha256(bytes)};
  emit(path, bytes);
}
const center = b => b.min.map((v,i) => (v + b.max[i]) / 2);
const solid = (name, color) => ({name, color:[...color,1]});
const glass = solid("Glass", [.055,.13,.19]);
const rubber = solid("Rubber", [.048,.052,.059]);
const textures = new Map();
for (const file of ["Primera.BMP","KlTire1.bmp","KlWhl1.bmp","KlWhl1b.bmp","GT4 WORK.jpg"]) {
  const bytes = read(file);
  if (file.endsWith("bmp") || file.endsWith("BMP")) assert.ok(bytes.equals(read("Primera/maps/" + file)));
  const url = "/assets/vehicles/park-v1-" + file.toLowerCase().replace(" ", "-");
  emit("public" + url, bytes);
  textures.set(file.toUpperCase(), {name:file, textureUrl:url, textureFlipY:false});
}

// Count the 3DS editor's objects and triangles. Compare the entire position
// multiset of each Primera face with its TVM counterpart, independent of UV splits.
function objects(file) {
  const b = read(file), result = [];
  function walk(start, end, object) {
    for (let p=start; p<end;) {
      const tag=b.readUInt16LE(p), next=p+b.readUInt32LE(p+2);
      assert.ok(next>p+5 && next<=end);
      if ([0x4d4d,0x3d3d,0x4100].includes(tag)) walk(p+6,next,object);
      if (tag===0x4000) {
        const stop=b.indexOf(0,p+6);
        assert.ok(stop>=p+6 && stop<next);
        const item={name:b.toString("ascii",p+6,stop)};
        result.push(item); walk(stop+1,next,item);
      }
      if (tag===0x4110 || tag===0x4120) {
        const n=b.readUInt16LE(p+6), step=tag===0x4110?12:8;
        assert.ok(p+8+n*step<=next);
        const rows=Array.from({length:n},(_,i)=>[0,1,2].map(j=>step===12?
          b.readFloatLE(p+8+i*step+j*4):b.readUInt16LE(p+8+i*step+j*2)));
        if (tag===0x4110) object.positions=rows.map(([x,y,z])=>[x,z,y]);
        else object.faces=rows;
      }
      p=next;
    }
  }
  walk(0,b.length);
  return result;
}
function checkPrimera(original, mesh) {
  const faces=original.flatMap(o=>o.faces.map(face=>face.map(i=>o.positions[i])));
  for(let at=0;at<mesh.indices.length;at+=3) {
    const tri=mesh.indices.slice(at,at+3).map(i=>mesh.positions.slice(3*i,3*i+3));
    const match=faces.findIndex(face=>{
      const rest=[...face];
      return tri.every(v=>{
        const i=rest.findIndex(p=>p.every((n,k)=>Math.abs(n-v[k])<.0001));
        return i>=0 && rest.splice(i,1).length===1;
      });
    });
    assert.ok(match>=0,"Primera triangle " + at/3);
    faces.splice(match,1);
  }
  assert.equal(faces.length,0);
}

// MGR4 texture ids are one-based references to the post-MEND table.
// Three missing Primera wheel maps reuse their peers on the same axle.
function bindings(b, mesh) {
  let p=16;
  while (b.toString("ascii",p,p+4)!=="MGR4") p+=8+b.readUInt32LE(p+4);
  const tail=b.subarray(b.length-mesh.trailerBytes);
  const n=tail.readUInt32LE(0), strings=tail.subarray(12+8*n);
  if (!n) assert.equal(tail.length,12);
  else assert.equal(tail.readUInt32LE(4),strings.length);
  if (n) assert.equal(tail.readUInt32LE(8),n);
  return mesh.groups.map((_,i)=>{
    const id=b.readUInt32LE(p+12+172*i);
    if (!id) return null;
    assert.ok(id<=n);
    const offset=tail.readUInt32LE(12+8*(id-1)), size=tail.readUInt32LE(16+8*(id-1));
    assert.equal(strings[offset+size],0);
    const name=strings.toString("ascii",offset,offset+size).split("\\").at(-1);
    assert.ok(textures.has(name),name);
    return name;
  });
}
const cars = {
  primera:{file:"FreeCar.tvm", comparison:"primera.3DS", scale:.01, axles:[[11,12,13],[2,3,4],[8,9,10],[5,6,7]], body:[0,1,14]},
  gt4:{file:"GT4.tvm", comparison:"gt4.3DS", scale:.073, axles:[[0,2],[12,10],[9,8],[13,11]], body:[5,6], trim:[1,3,4,7]},
  jeep:{file:"Jeep.tvm", comparison:"Jeep.3DS", scale:.40, axles:[], body:Array.from({length:15},(_,i)=>i)},
};
const comparison = {};
for (const [car,{file,comparison:reference,scale,axles,body,trim}] of Object.entries(cars)) {
  const b=read(file), m=decodeImprezaTvm(b,file), web=webTvmMesh(m);
  const native=objects(reference);
  comparison[car]={reference, objects:native.map(o=>[o.name,o.faces.length]), maps:bindings(b,m)};
  assert.equal(native.reduce((sum,o)=>sum+o.faces.length,0),m.triangleCount);
  if (car==="primera") {
    assert.ok(read(reference).equals(read("Primera/primera.3DS")));
    checkPrimera(native,m);
  }
  const used=[];
  function split(key, ids, wheel=false) {
    const positions=[], normals=[], uvs=[], indices=[], groups=[], materials=[];
    for (const index of ids) {
      used.push(index);
      const {firstVertex:v,vertexCount:n,firstFace:f,triangleCount:t}=m.groups[index];
      const base=positions.length/3;
      groups.push({start:indices.length,count:3*t,materialIndex:materials.length});
      indices.push(...web.indices.slice(f*3,(f+t)*3).map(i=>i-v+base));
      uvs.push(...web.uvs.slice(v*2,(v+n)*2));
      for (const [src,dst] of [[web.positions,positions],[web.normals,normals]]) {
        for(let i=v*3;i<(v+n)*3;i+=3) {
          const [x,y,z]=src.slice(i,i+3);
          dst.push(...(car==="jeep"?[z,y,-x]:[-x,y,-z]));
        }
      }
      const maps=comparison[car].maps;
      let material=textures.get(maps[index] ?? (car==="primera"?maps[index-3]:null));
      if (car==="jeep") material=[8,11].includes(index)?glass:[0,1,7,9,13].includes(index)?rubber:
        index===14?solid("Lamps",[1,.73,.31]):solid("Ochre",[.74,.29,.06]);
      materials.push(material ?? (index===3 ? glass : rubber));
    }
    const pivot=wheel?center(meshBounds(positions)):[0,0,0];
    for(let i=0;i<positions.length;i++) positions[i]=(positions[i]-pivot[i%3])*scale;
    publish(key,key.replaceAll("-"," ").toUpperCase(),file,{positions,indices,normals,uvs,groups,materials},{groups:ids,scale,pivot});
    return {part:key,offset:pivot.map(v=>v*scale)};
  }
  split(car,body);
  if (trim) split(car+"-trim",trim);
  wheels[car]=axles.map((ids,i)=>split(car+"-"+["fl","fr","rl","rr"][i],ids,true));
  assert.deepEqual(used.sort((a,b)=>a-b),m.groups.map(g=>g.materialIndex));
}

// These two text X files each have a single identity frame, one material,
// triangles and one normal per vertex. Map +X forward to Web -Z for the body.
for (const key of ["truck","tire"]) {
  const file="vehicle/"+key+".x", text=read(file).toString("ascii").split("Frame Body {")[1];
  const values=s=>s.match(/-?\d+(?:\.\d+)?/g).map(Number);
  assert.deepEqual(values(text.split("FrameTransformMatrix {")[1].split("}")[0]),[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  function vectors(chunk) {
    const rows=chunk.trim().split(/\r?\n/);
    const count=values(rows.shift())[0];
    const xyz=rows.splice(0,count).flatMap(row=>{
      const [x,y,z]=values(row);
      return key==="truck"?[-z,y,-x]:[x,y,-z];
    });
    const faces=values(rows.shift())[0];
    const indices=rows.slice(0,faces).flatMap(row=>{
      const [n,a,b,c]=values(row);
      assert.equal(n,3);
      return [a,c,b];
    });
    return {xyz,indices};
  }
  const {xyz:positions,indices}=vectors(text.split("Mesh staticMesh {")[1]);
  const normal=vectors(text.split("MeshNormals {")[1]);
  assert.deepEqual(normal.indices,indices);
  const material=values(text.split("Material {")[1].split("}")[0]).slice(0,3);
  publish(key,key==="truck"?"Truck · X":"Tire · X",file,{positions,indices,normals:normal.xyz,
    groups:[{start:0,count:indices.length,materialIndex:0}],materials:[solid(key,material)]});
}
for (const file of ["vehicle/truck.bod","vehicle/truck_test.bod"]) {
  assert.equal(read(file).toString("ascii",4,11),"truck.x");
}

const dboFile="vehicle/terrain.dbo", dbo=decodePark(read(dboFile));
const light=read("vehicle/terrain_lightmap.png"), floor=read("vehicle/floor.png");
const lightUrl="/assets/vehicles/park-v1-light.png", floorUrl="/assets/vehicles/park-v1-field.png";
emit("public"+lightUrl,light);
emit("public"+floorUrl,await bakeFloor(dbo.terrainbase.rows,floor,light));
const surfaces=[];
for (const name of ["terrainbase","jumps"]) {
  const file="vehicle/"+name+".obj";
  const objects=new OBJLoader().parse(read(file).toString("utf8")).children;
  assert.equal(objects.length,name==="jumps"?5:1);
  for(const object of objects) {
    const xyz=Array.from(object.geometry.attributes.position.array);
    const {positions,normals,uvs}=matchSurface(dbo[name],xyz);
    const pivot=center(meshBounds(positions));
    const key=name==="jumps"?"ramp-"+object.name.toLowerCase():"valley";
    const indices=Array.from({length:positions.length/3},(_,i)=>i);
    const groups=[{start:0,count:indices.length,materialIndex:0}];
    const materials=[{name:object.name,textureUrl:name==="jumps"?lightUrl:floorUrl,textureFlipY:false}];
    for(let i=0;i<positions.length;i++) positions[i]-=pivot[i%3];
    publish(key,object.name,dboFile,{positions,indices,normals,uvs,groups,materials},{obj:file,pivot});
    surfaces.push({key,name:object.name,pivot});
    if(name==="terrainbase") {
      // Standalone OBJ has no ramp shadow. Use its own UVs with the floor tile.
      const url="/assets/vehicles/park-v1-grid.png";
      emit("public"+url,floor);
      const attrs=object.geometry.attributes;
      publish("basin","Terrain OBJ",file,{positions:xyz.map((x,i)=>x-pivot[i%3]),
        normals:Array.from(attrs.normal.array),uvs:Array.from(attrs.uv.array),indices,groups,
        materials:[{name:"Floor",textureUrl:url,textureFlipY:true}]},{pivot});
    }
  }
  assert.equal(dbo[name].faces.size,0);
}
const frames={terrain:dbo.terrainbase.matrix,jumps:dbo.jumps.matrix};
emit("src/content/motor-park.json",Buffer.from(JSON.stringify({
  folder, revision:"f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25",sources,parts,comparison,wheels,frames,surfaces
},null,2)+"\n"));
console.log({inputs:Object.keys(sources).length,parts:Object.keys(parts).length,primeraMatchedTriangles:661,check});
