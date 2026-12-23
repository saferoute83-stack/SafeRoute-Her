"""Build the regional support index from Geofabrik's southern-zone PBF and polygon.
Usage: python scripts/index-support.py southern-zone-latest.osm.pbf southern-zone.poly
Requires the Python osmium package. Data © OpenStreetMap contributors, ODbL 1.0.
"""
import gzip
import json
import sys
from pathlib import Path
import osmium

pbf, polygon = sys.argv[1:]
out = Path(__file__).resolve().parents[1] / 'server/src/osm/data/south-india.json.gz'
out.parent.mkdir(exist_ok=True)
outline = [list(map(float, line.split())) for line in Path(polygon).read_text().splitlines() if len(line.split()) == 2]
assert len(outline) > 3 and outline[0] == outline[-1]
reader = osmium.io.Reader(pbf, osmium.osm.NOTHING)
stamp = reader.header().get('osmosis_replication_timestamp')
reader.close()
assert stamp
selectors = {
    'amenity': {'police', 'hospital', 'clinic', 'pharmacy', 'bus_station', 'fuel'},
    'healthcare': {'hospital', 'clinic', 'pharmacy'},
    'railway': {'station', 'halt'}, 'station': {'subway'}, 'highway': {'bus_stop'}
}
tags = osmium.filter.TagFilter(*[(k, v) for k in selectors for v in selectors[k]])
source = osmium.FileProcessor(pbf, osmium.osm.NODE | osmium.osm.WAY).with_locations('sparse_mem_array')
rows = []
for item in source.with_filter(tags):
    data = item.tags
    if item.is_node():
        if not item.location.valid():
            continue
        x, y = item.lon, item.lat
    else:
        points = [(p.lon, p.lat) for p in item.nodes if p.location.valid()]
        if not points:
            continue
        xs, ys = zip(*points)
        x, y = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    props = {k: data.get(k) for k in (*selectors, 'subway', 'name', 'name:en', 'phone', 'contact:phone',
             'opening_hours', 'addr:street', 'addr:housenumber', 'addr:suburb', 'addr:city', 'addr:postcode')
             if data.get(k)}
    rows.append([item.type_str(), item.id, round(y, 6), round(x, 6), props])
assert len(rows) > 1000
with out.open('wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', mtime=0) as compressed:
    compressed.write(json.dumps({'license': '© OpenStreetMap contributors, ODbL 1.0 via Geofabrik',
                                 'date': stamp, 'outline': outline, 'rows': rows},
                                ensure_ascii=False, separators=(',', ':')).encode())
print(stamp, len(rows), 'facilities', out.stat().st_size, 'bytes')
