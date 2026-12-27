"""Extract public named roads and landmarks from the same ODbL street snapshot."""
from pathlib import Path
import gzip
import json
import sys
import osmium

root = Path(__file__).resolve().parents[1] / 'server/src/osm'
regions = json.loads((root / 'regions.json').read_text())
pbf = sys.argv[1]
reader = osmium.io.Reader(pbf, osmium.osm.NOTHING)
date = reader.header().get('osmosis_replication_timestamp')
reader.close()
assert date
areas = {}
places = {region: {} for region in regions}
for region, (s, w, n, e) in regions.items():
    for y in range(int(s*10),int(n*10)+1):
        for x in range(int(w*10),int(e*10)+1):
            areas.setdefault((y,x),[]).append(region)
names = ('name:en','name','name:ta','name:te','name:kn','name:ml','name:hi','alt_name','short_name')
features = ('amenity','railway','public_transport','shop','tourism','leisure','place','aeroway','historic','highway')
source = osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations('sparse_mem_array')
for item in source.with_filter(osmium.filter.KeyFilter(*names)):
    if item.is_way() and not item.nodes:
        continue
    p = item if item.is_node() else item.nodes[len(item.nodes)//2]
    if not p.location.valid():
        continue
    lat,lon = p.lat,p.lon
    for region in areas.get((int(lat*10),int(lon*10)),()):
        s,w,n,e = regions[region]
        if not (s <= lat <= n and w <= lon <= e):
            continue
        tags = item.tags
        feature = next((k for k in features if k in tags), None)
        if not feature or tags.get('access') in ('private','no'):
            break
        category = tags[feature].replace('_', ' ')
        if feature == 'highway' and category not in ('bus stop','bus station'):
            if item.is_node() or category in ('construction','proposed'):
                break
            category = 'street'
        if tags.get('station') == 'subway' or tags.get('subway') == 'yes':
            category = 'metro station'
        labels = list(dict.fromkeys(tags[key].strip() for key in names if tags.get(key,'').strip()))
        if not labels:
            break
        address = ', '.join(dict.fromkeys(tags[k] for k in ('addr:housenumber','addr:street','addr:suburb','addr:city','addr:postcode') if tags.get(k)))
        scale = 50 if category == 'street' else 1000
        key = (category,labels[0].casefold(),round(lat*scale),round(lon*scale))
        places[region].setdefault(key,[labels,category,address,round(lat,6),round(lon,6)])
        break
assert all(places.values())
out = root/'data/places.json.gz'
with out.open('wb') as raw, gzip.GzipFile(fileobj=raw,mode='wb',mtime=0) as stream:
    stream.write(json.dumps(dict(date=date,regions={k:list(v.values()) for k,v in places.items()}),
                            ensure_ascii=False,separators=(',',':')).encode())
print(date, len(places),sum(map(len,places.values())),out.stat().st_size)
