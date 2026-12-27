import { preparePlaces } from './place-index.js';
// Run in the image build, never on a web request. Only the original licensed
// extracts are published. All derived files live in this immutable image.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { regions, mapFile, checkHeader } from './regions.js';
import { packFacilities, loadSupportIndex, supportCells } from './regional.js';

mkdirSync(mapFile('prepared/'), {recursive:true});
loadSupportIndex();
const catalog = [];
for (const name of Object.keys(regions)) {
  const file = name.toLowerCase() + '.bin';
  const raw = gunzipSync(readFileSync(mapFile(file+'.gz')));
  const header = JSON.parse(raw.toString('utf8',4,4+raw.readUInt32LE()));
  catalog.push(checkHeader(name,header));
  writeFileSync(mapFile('prepared/'+file),raw);
  const cells = supportCells(header.bounds);
  if (!cells.size) throw Error('Missing city support data: ' + name);
  writeFileSync(mapFile('prepared/'+name.toLowerCase()+'.cells'),JSON.stringify([...cells]));
}
preparePlaces(catalog);
packFacilities();
writeFileSync(mapFile('prepared/catalog.json'), JSON.stringify(catalog));
