import assert from "node:assert/strict";
import { createCanvas, loadImage } from "@napi-rs/canvas";

// Narrow decoder for the two sibling frames of this MAGICDBO v1 export.
// Skip the exporter comment. Never copy registration data into a product asset.
export function decodePark(bytes) {
  assert.equal(bytes.toString("ascii",4,12),"MAGICDBO");
  assert.equal(bytes.readUInt32LE(12),1);
  function field(block, id) {
    for (let at=0; at+8<=block.length;) {
      const code=block.readUInt32LE(at), size=block.readUInt32LE(at+4);
      const end=at+8+size;
      assert.ok(end<=block.length);
      if (code===id) return block.subarray(at+8,end);
      at=end;
    }
    throw Error("Missing DBO field "+id);
  }
  const floats=(b,count,offset=0)=>Array.from({length:count},(_,i)=>b.readFloatLE(offset+4*i));
  const root=field(bytes.subarray(24),1);
  const terrain=field(root,105), jumps=field(terrain,105);
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  assert.deepEqual(floats(field(root,102),16),identity);
  function decode(frame,stride,vertexCount,indexCount) {
    const matrix=floats(field(frame,102),16), mesh=field(frame,103);
    const vertices=field(mesh,115), indices=field(mesh,116);
    assert.equal(field(mesh,112).readUInt32LE(),stride);
    assert.equal(field(mesh,113).readUInt32LE(),vertexCount);
    assert.equal(field(mesh,114).readUInt32LE(),indexCount);
    assert.equal(vertices.length,stride*vertexCount);
    assert.equal(indices.length,indexCount*2);
    const names=field(mesh,128);
    assert.ok(names.includes("terrain_lightmap.png"));
    if (stride===40) assert.ok(names.includes("floor.png"));
    const rows=Array.from({length:vertexCount},(_,i)=>{
      const [x,y,z,nx,ny,nz,...uv]=floats(vertices,stride/4,i*stride);
      return {p:[x,y,-z],n:[nx,ny,-nz],uv:uv.slice(-2),floor:uv.slice(0,2)};
    });
    const faces=new Map();
    for (let i=0;i<indexCount;i+=3) {
      const face=[0,2,1].map(k=>rows[indices.readUInt16LE(2*(i+k))]);
      const key=signature(face.map(v=>v.p));
      assert.ok(!faces.has(key));
      faces.set(key,face);
    }
    return {matrix,faces,rows};
  }
  const terrainbase=decode(terrain,40,1024,5766), ramps=decode(jumps,32,353,660);
  assert.deepEqual(terrainbase.matrix,[5,0,0,0,0,1,0,0,0,0,5,0,0,0,0,1]);
  assert.deepEqual(ramps.matrix,identity.with(13,-11.249957084655762));
  return {terrainbase,jumps:ramps};
}

// Preserve the OBJ group boundaries and the per-corner UV seams of the DBO.
// Matching sorted vertices also permits opposite winding in DirectX.
const point = p => p.map(v=>Math.round(v*1e4)).join(",");
const signature = points => points.map(point).sort().join("/");
export function matchSurface(model, xyz) {
  const positions=[], normals=[], uvs=[];
  for(let i=0;i<xyz.length;i+=9) {
    const key=signature([0,3,6].map(n=>xyz.slice(i+n,i+n+3)));
    const face=model.faces.get(key);
    assert.ok(face,"Unmatched OBJ triangle "+key);
    model.faces.delete(key);
    for(const v of face) {
      positions.push(...v.p);
      normals.push(...v.n);
      uvs.push(...v.uv);
    }
  }
  return {positions,normals,uvs};
}

// v2 has one texture per material. Flatten the terrain's two UV channels.
// The first channel is an affine function of the lightmap UV for this grid.
export async function bakeFloor(rows, floorBytes, lightBytes) {
  const size=512;
  async function pixels(bytes,width) {
    const image=await loadImage(bytes);
    assert.equal(image.width,width);assert.equal(image.height,width);
    const ctx=createCanvas(width,width).getContext("2d");
    ctx.drawImage(image,0,0);
    return ctx.getImageData(0,0,width,width).data;
  }
  const floor=await pixels(floorBytes,128), light=await pixels(lightBytes,size);
  const canvas=createCanvas(size,size), ctx=canvas.getContext("2d");
  const out=ctx.createImageData(size,size);
  const channels=[0,1].map(axis=>{
    const low=rows.reduce((a,b)=>a.uv[axis]<b.uv[axis]?a:b);
    const high=rows.reduce((a,b)=>a.uv[axis]>b.uv[axis]?a:b);
    const slope=(high.floor[axis]-low.floor[axis])/(high.uv[axis]-low.uv[axis]);
    const coord=u=>low.floor[axis]+(u-low.uv[axis])*slope;
    for(const v of rows) assert.ok(Math.abs(v.floor[axis]-coord(v.uv[axis]))<.00001);
    return i=>Math.floor(coord((i+.5)/size)*128)&127;
  });
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const dst=4*(x+size*y),src=4*(channels[0](x)+128*channels[1](y));
    for(let c=0;c<3;c++) out.data[dst+c]=Math.round(2*light[dst+c]*floor[src+c]/255);
    out.data[dst+3]=255;
  }
  ctx.putImageData(out,0,0);
  return canvas.toBuffer("image/png");
}
