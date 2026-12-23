// Recover overlooked source media and identify alternate archive models for the XML grid.
// All inputs stay in the original archives. Existing published manifests stay immutable.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { Texture, TextureLoader, Vector3, Box3, Matrix3 } from "three";
import { TDSLoader } from "three/examples/jsm/loaders/TDSLoader.js";
import { decodeTvmGeometry, webTvmMesh, meshBounds } from "./impreza-source.mjs";
import { decodeXmlMaterials } from "./archive-xml-source.mjs";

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

const dominus=JSON.parse(await local("public/assets/ports/archive-dominus.json"));
const entries={
  Lamp:{relation:"same-model",assetId:path.basename(lampUrl,".json"),url:lampUrl,source:lampFile,vertices:lamp.vertexCount,triangles:lamp.triangleCount,
    opacities:lampMaterials.filter(m=>m.color[3]<1).map(m=>({meshName:"Lamp",materialName:m.name,materialIndex:m.index,opacity:m.color[3]}))},
  MainBoard:{relation:"alternate-format",...board},
  Fontaine:{relation:"alternate-draft",...draft},
};
for(const [name,id] of [["Bushx1","bush_01"],["Bushx1_1","bush_01"],["Bushx1_2","bush_01"],["Bushx2","bush_02"],["Bushx3","bush_03"],["Bushx4","bush_04"],["green01","tree_green01"]]){
  const model=dominus.models.find(m=>m.id===id);
  assert.ok(model,id);
  if(!references.some(r=>r.file===model.source)){
    const bytes=receipt("archive",model.source,await source(model.source));assert.equal(sha(bytes),model.sourceSha256);
  }
  entries[name]={relation:"alternate-dominus",modelId:id,source:model.source,sourceSha256:model.sourceSha256,vertices:model.vertices,triangles:model.triangles};
}
const manifest={schema:"graphysx.object-library-recovery/v1",references,entries,textures};
await publish("src/content/object-library-recovered.json",manifest);
console.log(JSON.stringify({check,exact:1,alternatives:Object.keys(entries).length-1,unresolved:3,sourceFiles:references.length,boardTriangles:board.triangles}));
