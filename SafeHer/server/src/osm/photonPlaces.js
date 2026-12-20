import {fetchJson} from './http.js';
import {haversineMeters} from './geo.js';

// Keep private geocoding installations private unless they explicitly opt in.
const origin = process.env.PHOTON_URL ?? (process.env.NOMINATIM_URL ? '' : 'https://photon.komoot.io');

function place(feature) {
  if (feature?.geometry?.type !== 'Point' || !Array.isArray(feature.geometry.coordinates)) return null;
  const [lng,lat] = feature.geometry.coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) return null;
  const p = feature.properties || {};
  const text = key => typeof p[key] === 'string' ? p[key].trim() : '';
  const join = parts => [...new Set(parts.filter(Boolean))].join(', ');
  const street = [text('housenumber'),text('street')].filter(Boolean).join(' ');
  const city = text('city') || text('town') || text('village');
  const label = text('name') || street || text('locality') || text('district') || city;
  if (!label) return null;
  const address = join([label,street,text('locality'),text('district'),city,text('county'),text('state'),text('country')]);
  const area = join([street || label,text('locality') || text('district')]);
  return {lat,lng,area,city,address,shortName:label,type:text('osm_value'),category:text('osm_key')};
}

export async function photonPlaces(query, near, limit) {
  if (!origin) throw Error('No alternative geocoder configured');
  const reverse = !query;
  const target = new URL(reverse ? 'reverse' : 'api/', origin.replace(/\/+$/, '') + '/');
  target.searchParams.set('lang','en');
  target.searchParams.set('limit',String(limit));
  if (!reverse) target.searchParams.set('q',query);
  if (near) {
    const digits = reverse ? 4 : 2;
    target.searchParams.set('lat', near[0].toFixed(digits));
    target.searchParams.set('lon', near[1].toFixed(digits));
  }
  if (reverse) target.searchParams.set('radius','0.3');
  const data = await fetchJson(target.href, {timeoutMs:5000});
  if (!Array.isArray(data?.features)) throw Error('Address lookup unavailable');
  const found = data.features.map(place).filter(Boolean);
  if (reverse) {
    const closest = found.find(p => haversineMeters(near[0],near[1],p.lat,p.lng) <= 300);
    if (!closest) return null;
    const {address,area,city,lat,lng} = closest;
    return {address,area,city,lat,lng};
  }
  const seen = new Set();
  return found.flatMap(({address,shortName,lat,lng,type,category}) => {
    const id = shortName.toLowerCase() + ':' + lat.toFixed(4) + ':' + lng.toFixed(4);
    if (seen.has(id)) return [];
    seen.add(id);
    return [{name:address,shortName,lat,lng,type,category}];
  }).slice(0,limit);
}
