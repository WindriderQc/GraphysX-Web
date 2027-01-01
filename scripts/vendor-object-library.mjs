// Keep the large discovery catalog and raw native buffers out of the browser.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArchivedXml } from './archive-xml-source.mjs';
import { decodeTvmGeometry, webTvmMesh } from './impreza-source.mjs';

const root = process.argv.find(arg => arg.startsWith('--archive='))?.slice(10);
assert.ok(root, 'Pass --archive=path/to/GraphysX');
const read = file => JSON.parse(readFileSync(file));
const catalog = read('src/content/object-library-catalog.json');
const { models, portPlacements } = read('public/assets/ports/archive-dominus.json');
function original({ source, sha256, sourceSha256 }) {
  const bytes = readFileSync(join(root, source));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), (sha256 ?? sourceSha256).toLowerCase(), source);
  return bytes;
}
const sourceXml = original(catalog.sourceDocument);
const rows = parseArchivedXml(sourceXml.toString()).objects;
assert.equal(rows.length, 61);
const entries = rows.map(record => {
  const row = catalog.objects[record.index];
  for (const [key, value] of Object.entries(record)) assert.deepEqual(value, row[key], record.name + '.' + key);
  const model = models.find(m => m.id === record.name.toLowerCase());
  if (model) {
    assert.equal(basename(record.pathToMesh.replaceAll('\\', '/')).toLowerCase(), basename(model.source).toLowerCase());
    original(model);
  }
  const port = portPlacements.find(p => p.name === record.name);
  if (port) for (const key of ['position', 'rotation', 'scale']) assert.deepEqual(record[key], port[key]);
  const kind = model ? 'dominus' : row.family === 'primitive' ? 'primitive'
    : Object.hasOwn(catalog.assets.tvm, record.name) ? 'tvm' : 'missing';
  return { record, family: row.family, kind, port: Boolean(port) };
});
assert.equal(entries.filter(e => e.port).length, 28);
assert.equal(entries.filter(e => e.kind === 'missing').length, 13);
const { Prisme, Airplane } = catalog.assets.tvm;
// Prisme has no usable normals or UVs. Let the renderer compute vertex normals.
const { positions, indices } = webTvmMesh(decodeTvmGeometry(original(Prisme), Prisme.source));
const plane = read('public/assets/ports/archive-xml-worlds-v2.json').models.find(m => m.source === Airplane.source);
original(plane);
assert.equal(plane.sha256.toUpperCase(), Airplane.sha256);
const target = 'src/content/object-library-placements.json';
const payload = JSON.stringify({ entries, sourceXmlBase64: sourceXml.toString('base64'), prism: { positions, indices }, airplane: plane.url }) + '\n';
if (process.argv.includes('--check')) assert.equal(readFileSync(target, 'utf8').trim(), payload.trim());
else writeFileSync(target, payload);
console.log('ObjectLibrary: 61 records, 48 visuals, 13 unresolved pivots.');
