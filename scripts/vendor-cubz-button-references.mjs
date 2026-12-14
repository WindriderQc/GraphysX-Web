import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const archive = path.resolve(process.argv.find(arg => arg.startsWith("--archive="))?.slice(10) ?? "../GraphysX");
const sourcePaths = {
  controller: "Yanik C++ BCKUP/CubZ (2).cpp",
  manager: "Yanik C++ BCKUP/AtmelCubxCar/MenuManager.cpp",
  atmel: "Yanik C++ BCKUP/TV3DMoteur.cpp",
};
const sourcePins = {
  controller: "1337ae604176b7b31e664f74b9eb02f926dc1da9f018e9a6d6bc618288ca28f6",
  manager: "cdd3817a9a7ede9ebf40a2bacf8e4c4e4f20c78a22439d8eefa70e2b026d0d5c",
  atmel: "dd0195b9f11c8fee4b0e5a0110b917cbfcfc75ebbfbd4414df8f134873b3606f",
};
const source = name => {
  const bytes = readFileSync(path.join(archive, sourcePaths[name]));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sourcePins[name], sourcePaths[name]);
  return bytes.toString("latin1");
};
const controller = source("controller");
const manager = source("manager");
const atmel = source("atmel");
const modelPattern = controller.match(/sprintf\(BufferTVMName,\s*"([^"]+)",\s*i\+1\)/)[1];
const exitModel = controller.match(/clInsideCubXExitBtn = new CL3DObject\("([^"]+)"/)[1];
const [, levels, keysPerLevel] = controller.match(/for\(j=0;j<(\d+);j\+\+\)[^\n]*\r?\n\{\r?\nfor\(i=0;i<(\d+);i\+\+\)/);
assert.match(controller, /CreateBouton\(clInsideCubXBtn\[\(j\*4\)\+i\]->GetMesh\(\),j\+1\)/);
assert.match(controller, /CreateBouton\(clInsideCubXExitBtn->GetMesh\(\),ALLMENU_EXCEPT_MAIN\)/);
const createButton = manager.slice(manager.indexOf("void CLMenuManager::CreateBouton"), manager.indexOf("void CLMenuManager::CreateManagedMenu"));
assert.match(createButton, /stBtn3D\[NbrActuelBoutons\]\.NiveauMenu\s*=\s*Niveau/);
assert.doesNotMatch(createButton, /\bAction\b/);
const arrowModel = atmel.match(/pFleche->LoadTVM\("([^"]+)"/)[1];
const targetLevel = Number(atmel.match(/else if\(iIndex == pFleche->iMeshIndex\)[^\n]*\r?\n\s*\{\s*[^\n]*iNiveauActif\s*=\s*(\d+)/)[1]);
const normalize = filename => filename.replaceAll("\\\\", "/");
const document = {
  schema: "graphysx.cubz-button-references/v1",
  sources: Object.fromEntries(Object.entries(sourcePaths).map(([role, file]) => [role, { file, sha256: sourcePins[role] }])),
  keys: { modelPattern: normalize(modelPattern), firstNumber: 1, levels: Number(levels), keysPerLevel: Number(keysPerLevel) },
  exit: { model: normalize(exitModel), visibility: "ALLMENU_EXCEPT_MAIN" },
  atmelReturn: { model: normalize(arrowModel), targetLevel },
};
const output = new URL("../src/content/cubz-button-references.json", import.meta.url);
const body = JSON.stringify(document, null, 2) + "\n";
if (process.argv.includes("--check")) assert.equal(readFileSync(output, "utf8").replaceAll("\r\n", "\n"), body);
else writeFileSync(output, body);
console.log(JSON.stringify({ internalReferences: document.keys.levels * document.keys.keysPerLevel, exit: document.exit.model, atmelReturn: document.atmelReturn }));
