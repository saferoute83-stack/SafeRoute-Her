import { readFileSync } from 'node:fs';

export const regions = JSON.parse(readFileSync(new URL('./regions.json', import.meta.url)));
export const mapFile = file => new URL('./data/' + file, import.meta.url);
export const streetFiles = Object.keys(regions).map(name => name.toLowerCase()+'.bin.gz');
export const prepared = process.env.PREPARED_MAPS === '1';

export function checkHeader(region, header) {
  if (!Number.isFinite(Date.parse(header.date)) || !header.nodes ||
      JSON.stringify(header.bounds) !== JSON.stringify(regions[region])) {
    throw Error('Invalid street data for ' + region);
  }
  return {region, asOf:header.date.slice(0,10), date:header.date, bounds:header.bounds};
}

export function fresh(date) {
  const age = Date.now() - Date.parse(date);
  return age >= -86400000 && age < 90 * 86400000;
}
