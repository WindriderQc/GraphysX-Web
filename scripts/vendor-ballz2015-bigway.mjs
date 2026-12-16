import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const archive = process.argv.find(arg => arg.startsWith("--archive="))?.slice("--archive=".length);
const root = path.resolve(import.meta.dirname, "..");
const read = file => readFile(path.join(root, file), "utf8");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const host = JSON.parse(await read("server/ballz2015-host.json"));
assert.equal(host.formation.count, 8);
assert.equal(host.formation.initialCopiesPerActor, 2);
assert.equal(host.formation.loop, false);
assert.equal(host.formation.initialPathSpeed, 0);

const fixture = (await read("scripts/fixtures/prototypes/bigway-serialization-example.xml")).replace(/\r\n/g, "\n");
assert.equal(sha(fixture), "3d21124bef2582fccbf73765af812a8d971843d985219037fe1c162c8a922c1f");
assert.match(fixture, /<ArrayOfM_Flyer\b/);
assert.equal((fixture.match(/<m_Flyer>/g) ?? []).length, host.formation.count);
assert.equal((fixture.match(/<Orientations \/>/g) ?? []).length, host.formation.count);

if (archive) {
  const pins = new Map(host.sources);
  pins.set("Wrapper3D.h", "9017197cd39a3c8d1f7c3043fcb232e17ea6be36206187adae88a691df95d087");
  pins.set("m_3D.h", "d22cd221c039fca924ab64f75eed417914ac530dba286724d5e96f5836966aba");
  const source = async file => {
    const bytes = await readFile(path.join(archive, host.archive, file));
    assert.equal(sha(bytes), pins.get(file), file);
    return bytes.toString("latin1");
  };
  const [header, bigWay, wrapper, managed, form, follower] = await Promise.all(
    ["BigWay.h", "BigWay.cpp", "Wrapper3D.h", "m_3D.h", "MainForm.h", "SplineFollow.h"].map(source),
  );
  assert.equal((header.match(/Positions\.push_back\(Flyer3D->Mesh->GetPosition\(\)\)/g) ?? []).length, 2);
  assert.equal((header.match(/Orientations\.push_back\(Flyer3D->Mesh->GetRotation\(\)\)/g) ?? []).length, 2);
  assert.match(bigWay, /SavePoint\(void\)[\s\S]*?for each \(CLFlyer\* flyer in clFlyers\)[\s\S]*?Positions\.push_back\([\s\S]*?Orientations\.push_back\(/);
  const replay = bigWay.split("CLFormation::Simulate")[1].split("CLFormation::Debug")[0].replace(/\/\/.*$/gm, "");
  assert.match(replay, /new CLSplineFollow\(flyer->Flyer3D->Mesh, flyer->Positions, bLooped\)/);
  assert.doesNotMatch(replay, /SetSpeed\(/);
  assert.match(follower, /Mesh->SetPathSpeed\(0,\s*true\)/);
  const writer = wrapper.split("XMLDataWrapper(CLXMLData* data)")[1].split("~XMLDataWrapper")[0];
  assert.match(writer, /List<m_Flyer\^>/);
  assert.match(writer, /Path3D->Positions->Add/);
  assert.doesNotMatch(writer, /Orientations/);
  assert.match(wrapper, /Path3D->Orientations[\s\S]*?Orientations\.push_back/);
  assert.match(managed, /m_Flyer\s*:\s*m_PhysicalEntity[\s\S]*?m_Spline3D\^ Path3D/);
  assert.match(form, /m_Realisateur->GetActiveScene\(\)->clFormation->SavePoint\(\)/);
  assert.match(form, /m_Realisateur->GetActiveScene\(\)->clFormation->Simulate\(\)/);
  assert.match(form, /XMLData->Serialize\("C:[\\]+test[\\]+MyWorld\.xml"\)/);
  assert.match(form, /LoadFormation\(XMLData->Deserialized\("C:[\\]+test[\\]+MyWorld\.xml"\)\)/);
}
console.log("Verified BigWay capture, zero native replay speed, XML writer and reader, and the .NET serializer example.");
