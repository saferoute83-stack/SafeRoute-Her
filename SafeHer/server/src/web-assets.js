import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The same build produces both directories. An exact match against this
// small read-only table lets busy servers serve JS and CSS without queueing
// compression or a filesystem read behind password hashing.
export function packedAssets(clientDir) {
  const manifest = JSON.parse(readFileSync(join(clientDir,'web-pack.json'),'utf8'));
  const files = new Map();
  for (const [url, variants] of Object.entries(manifest)) {
    if (!/^\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(url)) throw Error('Invalid packed asset');
    files.set(url,{br:Buffer.from(variants.br,'base64'),gzip:Buffer.from(variants.gzip,'base64')});
  }
  return (req,res,next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const variants = files.get(req.path);
    if (!variants) return next();
    res.vary('Accept-Encoding');
    if (req.headers.range || !req.headers['accept-encoding']) return next();
    const coding = req.acceptsEncodings('br','gzip','identity');
    if (coding !== 'br' && coding !== 'gzip') return next();
    res.type(req.path.endsWith('.css') ? 'text/css' : 'text/javascript');
    res.set('Content-Encoding',coding);
    res.set('Cache-Control','public, max-age=31536000, immutable');
    res.set('ETag','"'+req.path.slice(8)+'-'+coding+'"');
    res.send(variants[coding]);
  };
}
