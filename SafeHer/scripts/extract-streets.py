"""Read Geofabrik southern India using pyosmium. Keep Chennai road geometry and access rules."""
import json
import sys

import osmium

bounds = (12.76, 79.99, 13.31, 80.36)
def local(point):
    return (point.location.valid() and bounds[0] <= point.lat <= bounds[2]
            and bounds[1] <= point.lon <= bounds[3])

def write(*record):
    print(json.dumps(record, ensure_ascii=False, separators=(',', ':')))

reader = osmium.io.Reader(sys.argv[1], osmium.osm.NOTHING)
write('header', bounds, reader.header().get('osmosis_replication_timestamp'))
reader.close()
source = osmium.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array')
ways = set()
for item in source.with_filter(osmium.filter.KeyFilter('highway', 'barrier', 'restriction', 'type')):
    if item.is_node():
        if local(item) and ('barrier' in item.tags or item.tags.get('highway') == 'traffic_signals'):
            write('point', item.id, dict(item.tags))
    elif item.is_way():
        if not item.nodes or not local(item.nodes[0]) or 'highway' not in item.tags:
            continue
        if all(local(p) for p in item.nodes):
            ways.add(item.id)
            write('street', item.id, dict(item.tags), [
                [p.ref, round(p.lat*1e6), round(p.lon*1e6)] for p in item.nodes])
    elif item.is_relation() and item.tags.get('type') == 'restriction':
        if any(m.type == 'w' and m.ref in ways for m in item.members):
            write('turn', dict(item.tags), [[m.role, m.type, m.ref] for m in item.members])
