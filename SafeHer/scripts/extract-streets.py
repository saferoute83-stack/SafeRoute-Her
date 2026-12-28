"""Stream public street geometry once for all selected regions using pyosmium."""
from contextlib import ExitStack
import json
from pathlib import Path
import sys

import osmium

regions = json.loads((Path(__file__).resolve().parents[1] / 'server/src/osm/regions.json').read_text())

def inside(y, x, box):
    return box[0] <= y <= box[2] and box[1] <= x <= box[3]

def extract(source_path, outputs):
    def write(city, *record):
        print(json.dumps(record, ensure_ascii=False, separators=(',', ':')), file=outputs[city])

    reader = osmium.io.Reader(source_path, osmium.osm.NOTHING)
    date = reader.header().get('osmosis_replication_timestamp')
    reader.close()
    if not date:
        raise ValueError('Missing OSM extract timestamp')
    ways = {}
    grid = {}
    for city in outputs:
        s,w,n,e = regions[city]
        for y in range(int(s*10), int(n*10)+1):
            for x in range(int(w*10), int(e*10)+1):
                grid.setdefault((y,x), []).append(city)
        write(city, 'header', regions[city], date)
    source = osmium.FileProcessor(source_path).with_locations('sparse_mem_array')
    for item in source.with_filter(osmium.filter.KeyFilter('highway', 'barrier', 'restriction', 'type')):
        if item.is_relation():
            if item.tags.get('type') != 'restriction':
                continue
            affected = {ways[m.ref] for m in item.members if m.type == 'w' and m.ref in ways}
            for city in affected:
                write(city, 'turn', dict(item.tags), [[m.role, m.type, m.ref] for m in item.members])
            continue
        if item.is_node():
            if 'barrier' not in item.tags and item.tags.get('highway') != 'traffic_signals':
                continue
            first = item
        elif item.is_way() and item.nodes and 'highway' in item.tags:
            first = item.nodes[0]
        else:
            continue
        if not first.location.valid():
            continue
        y, x = first.lat, first.lon
        for city in grid.get((int(y*10),int(x*10)), ()):
            box = regions[city]
            if not inside(y, x, box):
                continue
            if item.is_node():
                write(city, 'point', item.id, dict(item.tags))
            elif all(p.location.valid() and inside(p.lat, p.lon, box) for p in item.nodes):
                ways[item.id] = city
                write(city, 'street', item.id, dict(item.tags), [
                    [p.ref, round(p.lat*1e6), round(p.lon*1e6)] for p in item.nodes])
            break  # Regions are disjoint.

if __name__ == '__main__':
    if len(sys.argv) == 2:
        extract(sys.argv[1], {'Chennai': sys.stdout})
    else:
        with ExitStack() as files:
            requested = sys.argv[3:] or regions
            outputs = {city: files.enter_context((Path(sys.argv[2]) / (city.lower()+'.ndjson')).open('w'))
                       for city in requested if city in regions}
            if len(outputs) != len(requested):
                raise ValueError('Unknown or duplicate region')
            extract(sys.argv[1], outputs)
