// Recover overlooked source media and identify alternate archive models for the XML grid.
// All inputs stay in the original archives. Existing published manifests stay immutable.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { Texture, TextureLoader, Vector3, Box3, Matrix3 } from "three";
import { TDSLoader } from "three/examples/jsm/loaders/TDSLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { TGALoader } from "three/examples/jsm/loaders/TGALoader.js";
import { decodeTvmGeometry, webTvmMesh, meshBounds } from "./impreza-source.mjs";
import { decodeXmlMaterials, parseArchivedXml } from "./archive-xml-source.mjs";
import { encodeRgbaPng } from "./vendor-emitter-animation.mjs";

const root = path.resolve(import.meta.dirname, "..");
const option = name => process.argv.find(arg => arg.startsWith("--" + name + "="))?.slice(name.length + 3);
const archive = option("archive") ?? "C:/Users/Yanik/codes/GraphysX";
const datalake = option("datalake") ?? "E:/Media/Datalake";
const check = process.argv.includes("--check");
const media = "Yanik C++ BCKUP/Media/Models/";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const local = file => fs.readFile(path.join(root,file));
const source = file => fs.readFile(path.join(archive,file));
const publish = async (file, bytes) => {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(JSON.stringify(bytes));
  if (check) assert.deepEqual(await local(file), bytes, file);
  else await fs.writeFile(path.join(root,file),bytes);
};
const references = [];
function receipt(location, file, bytes) {
  references.push({ location, file, bytes: bytes.length, sha256: sha(bytes) });
  return bytes;
}

// TDSLoader understands the counted 3DS chunks and local matrices, but its stock
// readFaceArray assumes material groups contain consecutive faces. The 3DS chunks
// actually carry explicit face indices, which are interleaved in the motherboard.
class IndexedMaterial3dsLoader extends TDSLoader {
  readMaterialGroup(chunk) {
    const group = super.readMaterialGroup(chunk);
    this.sourceGroups.push(group);
    return group;
  }
  readFaceArray(chunk, mesh) {
    this.sourceGroups = [];
    super.readFaceArray(chunk, mesh);
    if (!this.sourceGroups.length) return;
    const original = Array.from(mesh.geometry.index.array);
    const ordered = [], assigned = new Set(), bindings = [];
    mesh.geometry.clearGroups();
    this.sourceGroups.forEach(({ name, index }, materialIndex) => {
      const start = ordered.length;
      for (const face of index) {
        assert.ok(face * 3 + 2 < original.length && !assigned.has(face), "Invalid or duplicate 3DS material face");
        assigned.add(face);
        ordered.push(...original.slice(face * 3, face * 3 + 3));
      }
      const count = ordered.length - start;
      mesh.geometry.addGroup(start, count, materialIndex);
      bindings.push({ name, faces: index.length, firstFace: index[0], lastFace: index.at(-1),
        consecutive: index.every((face, i) => face === start / 3 + i),
        triangleIndexSha256: sha(Buffer.from(JSON.stringify(ordered.slice(start)))) });
    });
    assert.equal(assigned.size * 3, original.length, "3DS material face coverage");
    mesh.geometry.setIndex(ordered);
    mesh.userData.faceBindings = bindings;
  }
}

// Capture texture references in memory without browser image loads.
function read3ds(bytes) {
  const originalLoad = TextureLoader.prototype.load;
  TextureLoader.prototype.load = function(name) { const texture = new Texture(); texture.name = name; return texture; };
  try {
    const result = new IndexedMaterial3dsLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength), "");
    result.updateMatrixWorld(true);
    return result;
  } finally { TextureLoader.prototype.load = originalLoad; }
}

const lampFile = media + "Lamp.TVM";
const lampBytes = receipt("archive", lampFile, await source(lampFile));
assert.equal(sha(lampBytes), "e9aa9dc6911b2fce8f2d27da45bfd553a11eda6755460c6601b4d398deec90e5");
const lampCopy = "Codes/" + lampFile;
assert.deepEqual(receipt("datalake",lampCopy,await fs.readFile(path.join(datalake,lampCopy))),lampBytes);
const lamp3ds = "dump/To Check/AtmelCubx/63_2003/AtmelCubx/Debug/Media/Lamp.3DS";
const lampOriginal = read3ds(receipt("datalake",lamp3ds,await fs.readFile(path.join(datalake,lamp3ds))));
const lamp = decodeTvmGeometry(lampBytes,lampFile), lampMesh = webTvmMesh(lamp), lampMaterials = decodeXmlMaterials(lampBytes,lamp);
const rawBounds = new Box3().setFromObject(lampOriginal);
const originalMeshes = [];
lampOriginal.traverse(object => { if(object.isMesh) originalMeshes.push(object); });
assert.equal(originalMeshes.length,1);
assert.deepEqual([originalMeshes[0].geometry.attributes.position.count,originalMeshes[0].geometry.index.count/3],[lamp.vertexCount,lamp.triangleCount]);
assert.deepEqual(originalMeshes[0].material.map(m=>m.name).sort(),lampMaterials.map(m=>m.name).sort());
for (const [a,b] of [[rawBounds.min,lamp.bounds.min],[rawBounds.max,lamp.bounds.max]]) {
  assert.ok(Math.hypot(a.x-b[0],a.z-b[1],a.y-b[2]) < .001,"Lamp.3DS and TVM bounds differ");
}
const lampUrl = "/assets/ports/archive-object-library-lamp-v1.json";
await publish("public"+lampUrl,{
  catalog:{label:"ObjectLibrary · lampe TVM",category:"archive-prop"},
  provenance:{archiveSource:lampFile,sourceSha256:sha(lampBytes),rawMaterialRecords:lampMaterials,original3ds:lamp3ds,coordinateBoundary:"Reflect native Z once. Preserve original offset and UVs."},
  sourceBounds:lamp.bounds,meshCount:1,vertexCount:lamp.vertexCount,triangleCount:lamp.triangleCount,
  meshes:[{name:"Lamp",positions:lampMesh.positions,normals:lampMesh.normals,uvs:lampMesh.uvs,indices:lampMesh.indices,groups:lampMesh.groups,
    materials:lampMaterials.map(record=>({name:record.name,color:record.color,textureUrl:null}))}],
});

const zipFile = media + "MainBoard_medPoly.3ds.zip", zipBytes = receipt("archive",zipFile,await source(zipFile));
const zip = unzipSync(zipBytes);
assert.deepEqual(Object.keys(zip).sort(),["mainboard.3DS","mb-ps-2.png","p4sba-mb.jpg"].sort());
const textures = [
  { name:"p4sba-mb.jpg",url:"/assets/ports/object-library-p4sba-mb-v1.jpg" },
  { name:"mb-ps-2.png",url:"/assets/ports/object-library-mb-ps-2-v1.png" },
];
for (const texture of textures) {
  const bytes=Buffer.from(zip[texture.name]);texture.sha256=sha(bytes);
  await publish("public"+texture.url,bytes);
}

// Lamp's matched TVM/3DS pair establishes the axis mapping [x,z,-y] for the
// alternative source 3DS models. Bake each object's local matrix into its vertices.
async function publish3ds(bytes, url, original, label, availableTextures=[]) {
  const group = read3ds(bytes), meshes=[], materialRecords=[], faceBindings=[];
  const p=new Vector3(), n=new Vector3();
  const convert = (v, result) => result.push(v.x,v.z,-v.y);
  group.traverse(object=>{
    if(!object.isMesh)return;
    const geometry=object.geometry, normalMatrix=new Matrix3().getNormalMatrix(object.matrixWorld);
    const positions=[],normals=[],uvs=[];
    for(let i=0;i<geometry.attributes.position.count;i++){
      p.fromBufferAttribute(geometry.attributes.position,i).applyMatrix4(object.matrixWorld);
      convert(p,positions);
      n.fromBufferAttribute(geometry.attributes.normal,i).applyMatrix3(normalMatrix).normalize();
      convert(n,normals);
      const uv=geometry.attributes.uv;
      if(uv)uvs.push(uv.getX(i),uv.getY(i));
    }
    assert.ok(positions.every(Number.isFinite)&&normals.every(Number.isFinite));
    const indices=Array.from(geometry.index.array), materials=(Array.isArray(object.material)?object.material:[object.material]).map(material=>{
      const texture=material.map?.name ? availableTextures.find(t=>t.name.toLowerCase()===material.map.name.toLowerCase()) : undefined;
      if(material.map?.name){assert.ok(texture,material.map.name);assert.deepEqual(material.map.repeat.toArray(),[1,1]);assert.deepEqual(material.map.offset.toArray(),[0,0]);}
      const record={name:material.name||"3DS default",color:[...material.color.toArray(),material.opacity],textureUrl:texture?.url??null,textureFlipY:true,
        specular:material.specular.toArray(),specularPower:material.shininess};
      materialRecords.push({...record,textureName:material.map?.name??null,bumpMapName:material.bumpMap?.name??null});
      return record;
    });
    const groups=geometry.groups.length?geometry.groups.map(g=>({start:g.start,count:g.count,materialIndex:g.materialIndex})):[{start:0,count:indices.length,materialIndex:0}];
    assert.equal(groups.reduce((count,g)=>count+g.count,0),indices.length);
    faceBindings.push({ mesh: object.name, groups: object.userData.faceBindings ?? [] });
    meshes.push({name:object.name,positions,normals,...(uvs.length?{uvs}:{}),indices,groups,materials});
  });
  assert.ok(meshes.length);
  const bounds=meshBounds(meshes.flatMap(mesh=>mesh.positions)), vertices=meshes.reduce((count,m)=>count+m.positions.length/3,0), triangles=meshes.reduce((count,m)=>count+m.indices.length/3,0);
  await publish("public"+url,{catalog:{label,category:"archive-prop"},provenance:{archiveSource:original,sourceSha256:sha(bytes),coordinateBoundary:"3DS Z-up to Web Y-up [x,z,-y]; original local matrices baked. Lamp TVM/3DS pair verifies the axis mapping.",materialRecords,faceBindings},sourceBounds:bounds,meshCount:meshes.length,vertexCount:vertices,triangleCount:triangles,meshes});
  return {url,assetId:path.basename(url,".json"),source:original,sourceSha256:sha(bytes),vertices,triangles,bounds};
}
const board=await publish3ds(Buffer.from(zip["mainboard.3DS"]),"/assets/ports/archive-object-library-mainboard-3ds-v1.json",zipFile+"!mainboard.3DS","ObjectLibrary · carte mère 3DS",textures);
assert.deepEqual([board.vertices,board.triangles],[16135,23376]);
const fountainFile=media+"fountain.3ds", fountain=receipt("archive",fountainFile,await source(fountainFile));
const fountainCopy="Yanik C++ BCKUP/Media/textures n else/fountain.3ds";
assert.deepEqual(receipt("archive",fountainCopy,await source(fountainCopy)),fountain);
const draft=await publish3ds(fountain,"/assets/ports/archive-object-library-fountain-3ds-v1.json",fountainFile,"ObjectLibrary · étude fountain.3ds");
assert.deepEqual([draft.vertices,draft.triangles],[5,6]);

// The Pipe Set ZIP preserves the named OBJ and all three source TGA maps. Package
// the original triangulated surface and losslessly decoded pixels in a GLB.
async function publishValveArchive() {
  const file=media+"pipe_set_01.zip", bytes=receipt("archive",file,await source(file)), zip=unzipSync(bytes);
  const obj=Buffer.from(zip["valve_handle.obj"]), notice=Buffer.from(zip["pipeset_read-me.txt"]);
  const copyright="Pipe Set 01 · archangelstudio · CC BY-NC-ND 3.0 · https://creativecommons.org/licenses/by-nc-nd/3.0/";
  assert.match(notice.toString("latin1"),/Attribution-Non-commercial-No Derivative Works 3\.0/i);
  const object=new OBJLoader().parse(obj.toString("utf8")), meshes=object.children.filter(child=>child.isMesh);
  assert.equal(meshes.length,1);
  const mesh=meshes[0], geometry=mesh.geometry, positions=Array.from(geometry.attributes.position.array);
  const normals=Array.from(geometry.attributes.normal.array), uvs=Array.from(geometry.attributes.uv.array);
  for(let i=1;i<uvs.length;i+=2)uvs[i]=1-uvs[i];
  const sourceVertices=obj.toString("utf8").split(/\r?\n/).filter(line=>line.startsWith("v ")).length;
  const triangles=positions.length/9;
  assert.equal(sourceVertices,276);
  assert.equal(triangles,obj.toString("utf8").split(/\r?\n/).filter(line=>line.startsWith("f "))
    .reduce((sum,line)=>sum+line.trim().split(/\s+/).length-3,0));
  const bounds=meshBounds(positions), chunks=[], bufferViews=[], accessors=[], images=[], maps=[];
  let length=0;
  function addBuffer(data,target) {
    const padding=(4-length%4)%4;
    if(padding){chunks.push(Buffer.alloc(padding));length+=padding;}
    const view={buffer:0,byteOffset:length,byteLength:data.length,...(target?{target}:{})};
    chunks.push(data);length+=data.length;return bufferViews.push(view)-1;
  }
  function attribute(values,components,minMax={}) {
    const data=Buffer.alloc(values.length*4);values.forEach((value,i)=>data.writeFloatLE(value,i*4));
    return accessors.push({bufferView:addBuffer(data,34962),componentType:5126,count:values.length/components,type:components===3?"VEC3":"VEC2",...minMax})-1;
  }
  const attributes={POSITION:attribute(positions,3,{min:bounds.min,max:bounds.max}),NORMAL:attribute(normals,3),TEXCOORD_0:attribute(uvs,2)};
  for(const kind of ["diffuse","normal","specular"]){
    const name="valve-handle_"+kind+".tga", raw=Buffer.from(zip[name]);
    const decoded=new TGALoader().parse(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
    assert.deepEqual([decoded.width,decoded.height],[512,512]);
    const pixels=Buffer.from(decoded.data), png=encodeRgbaPng(decoded.width,decoded.height,pixels);
    images.push({name,mimeType:"image/png",bufferView:addBuffer(png)});
    maps.push({name,sourceSha256:sha(raw),rgbaSha256:sha(pixels),pngSha256:sha(png)});
  }
  const license={credit:"Pipe Set 01 · archangelstudio",id:"CC-BY-NC-ND-3.0",url:"https://creativecommons.org/licenses/by-nc-nd/3.0/",noticeSha256:sha(notice)};
  const gltf={
    asset:{version:"2.0",generator:"GraphysX archived OBJ format conversion",copyright,
      extras:{source:file+"!valve_handle.obj",sourceSha256:sha(obj),license,originalNotice:notice.toString("latin1"),maps}},
    scene:0,scenes:[{nodes:[0]}],nodes:[{name:mesh.name,mesh:0}],
    meshes:[{name:mesh.name,primitives:[{attributes,material:0,mode:4}]}],accessors,bufferViews,
    buffers:[{byteLength:length}],images,samplers:[{wrapS:10497,wrapT:10497}],
    textures:images.map((_,source)=>({source,sampler:0})),
    materials:[{name:"02_-_Default",doubleSided:true,pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.65},
      normalTexture:{index:1},extensions:{KHR_materials_specular:{specularColorTexture:{index:2}}}}],
    extensionsUsed:["KHR_materials_specular"],
  };
  const json=Buffer.from(JSON.stringify(gltf)), jsonPad=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const binary=Buffer.concat([...chunks,Buffer.alloc((4-length%4)%4)]);
  const header=Buffer.alloc(20), binHeader=Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(header.length+jsonPad.length+binHeader.length+binary.length,8);
  header.writeUInt32LE(jsonPad.length,12);header.writeUInt32LE(0x4e4f534a,16);
  binHeader.writeUInt32LE(binary.length);binHeader.writeUInt32LE(0x004e4942,4);
  const url="/assets/ports/archive-object-library-valve-obj-v1.glb";
  await publish("public"+url,Buffer.concat([header,jsonPad,binHeader,binary]));
  return {relation:"alternate-format",assetId:"archive-object-library-valve-obj-v1",url,format:"gltf",
    source:file+"!valve_handle.obj",sourceSha256:sha(obj),sourceVertices,vertices:positions.length/3,triangles,bounds,license,maps};
}

const dominus=JSON.parse(await local("public/assets/ports/archive-dominus.json"));
const entries={
  Lamp:{relation:"same-model",assetId:path.basename(lampUrl,".json"),url:lampUrl,source:lampFile,vertices:lamp.vertexCount,triangles:lamp.triangleCount,
    opacities:lampMaterials.filter(m=>m.color[3]<1).map(m=>({meshName:"Lamp",materialName:m.name,materialIndex:m.index,opacity:m.color[3]}))},
  MainBoard:{relation:"alternate-format",...board},
  Fontaine:{relation:"alternate-draft",...draft},
  valve_handle:await publishValveArchive(),
};
const library = parseArchivedXml((await source("Archive/bckup/BallZ2015.bckup/Media/ObjectLibrary.xml")).toString()).objects;
const factory = (await source("Archive/bckup/BallZ2015.bckup/MeshFactory.h")).toString("latin1");
const header = (await source("Archive/GNet/Deps/Include/TV3D65/CTVMesh.h")).toString("latin1");
assert.match(factory, /class CLMeshX[\s\S]*?Mesh->SetAlphaTest\(true\);/);
assert.match(factory, /Mesh = Obj->Mesh->Duplicate\(name\);\s*Mesh->SetPosition/);
assert.match(header, /SetAlphaTest\(bool bEnable = true, int cReferenceValue = 128, bool bDepthBufferWrite = true, int iGroup = -1\)/);
assert.match(header, /Duplicate\(const char\* newMeshName = NULL, bool bShareMemory = true\)/);
const plants = {Bushx1:"bush_01", Bushx2:"bush_02", Bushx3:"bush_03", Bushx4:"bush_04", green01:"tree_green01"};
for (const {name,action,pathToMesh} of library) {
  const id = plants[action === "DUPLICATE" ? pathToMesh : name];
  if (!id) continue;
  const model=dominus.models.find(m=>m.id===id);
  assert.ok(model,id);
  if(!references.some(r=>r.file===model.source)){
    const bytes=receipt("archive",model.source,await source(model.source));assert.equal(sha(bytes),model.sourceSha256);
  }
  entries[name]={relation:"alternate-dominus",modelId:id,source:model.source,sourceSha256:model.sourceSha256,vertices:model.vertices,triangles:model.triangles};
}
// The probe exercises the historical constructor using a known variant, not a
// claim that bush_01.x and bush1.X were identical. Compare each TV3D face and
// UV with the existing gallery payload before using the measured alpha test.
const capture = (await local("scripts/fixtures/object-library-bush.csv")).toString().replace(/\r\n/g, "\n");
assert.equal(sha(capture), "1cda4e80cc40160e9018018356d5b59db3bf816610141454baffb8053de7966e");
const samples = capture.trim().split("\n").map(line => line.split(","));
const bush = library.find(row => row.name === "Bushx1");
const copies = library.filter(row => row.action === "DUPLICATE" && row.pathToMesh === bush.name);
assert.deepEqual(copies.map(copy => copy.name), ["Bushx1_1","Bushx1_2"]);
for (const row of [bush, ...copies]) {
  assert.deepEqual(samples.shift(), ["bush", ...row.position.map(String), ...bush.scale.map(String), "1", "128"]);
  assert.equal(entries[row.name].modelId, entries.Bushx1.modelId);
}
const mesh = JSON.parse(await local("public/assets/dominus-gallery/meshes/bush_01.json")).meshes[0];
assert.deepEqual(samples.shift(), ["mesh", "20", "10"]);
const vertices = samples.splice(0, 20).map(row => row.slice(1).map(Number));
const faces = samples.flatMap(row => [Number(row[1]),Number(row[3]),Number(row[2])]);
assert.deepEqual(faces,mesh.indices);
assert.deepEqual(vertices.flatMap(row => row.slice(6)), mesh.uvs);
vertices.flatMap(row => row.slice(0,3)).forEach((n,i) => assert.ok(Math.abs(n-mesh.positions[i])<1e-5));
const xMesh = {
  alphaReference: 128, duplicateSource: bush.name, duplicates: copies.map(row => row.name),
  probeSource: entries.Bushx1.source, captureSha256: sha(capture),
};
const manifest={schema:"graphysx.object-library-recovery/v1",references,entries,textures,xMesh};
await publish("src/content/object-library-recovered.json",manifest);
console.log(JSON.stringify({check,exact:1,alternatives:Object.keys(entries).length-1,unresolved:2,sourceFiles:references.length,boardTriangles:board.triangles,valveTriangles:entries.valve_handle.triangles}));
