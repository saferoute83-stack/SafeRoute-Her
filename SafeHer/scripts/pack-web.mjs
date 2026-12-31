// Build alongside the production website only. Never pack an HTML document,
// user response, external file, or a file without a Vite content hash.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
const assets = new URL('../client/dist/assets/', import.meta.url);
const pack = {};
let raw = 0, br = 0, gzip = 0;
for (const filename of readdirSync(assets).sort()) {
  if (!/^[\w-]+-[\w-]{8}\.(js|css)$/.test(filename)) continue;
  const file = readFileSync(new URL(filename,assets));
  if (file.length < 1024) continue;
  const b = brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
  const g = gzipSync(file,{level:9});
  raw += file.length;
  br += b.length;
  gzip += g.length;
  pack['/assets/'+filename] = {br:b.toString('base64'),gzip:g.toString('base64')};
}
if (!raw) throw Error('Build the client before preparing web assets.');
writeFileSync(new URL('../client/web-pack.json', import.meta.url), JSON.stringify(pack));
console.log('Packed public JS and CSS bytes', {files:Object.keys(pack).length,raw,br,gzip});
