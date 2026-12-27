"""Build a compact directed road graph for SafeHer. Input from extract-streets.py."""
from array import array
from collections import defaultdict
import gzip
import json
from pathlib import Path
import re
import sys

FOOT, BIKE, CAR = 1, 2, 4
SPEED = {'trunk':40, 'primary':32, 'secondary':28, 'tertiary':24, 'unclassified':19,
         'residential':18, 'living_street':10, 'service':10, 'road':15, 'motorway':60}
PATHS = {'footway', 'pedestrian', 'path', 'steps', 'corridor', 'bridleway', 'cycleway', 'track'}
OPEN = {'yes','permissive','designated','official'}
BLOCKED = {'no','private','agricultural','forestry','customers','delivery','destination','use_sidepath','permit','military'}
def access(tags, names, default):
    for name in names:
        if tags.get(name + ':conditional'):
            return False
        value = tags.get(name)
        if value in OPEN:
            return True
        if value in BLOCKED:
            return False
    return default

def allowed(tags, barrier=False):
    kind = tags.get('highway', '').removesuffix('_link')
    if tags.get('area') == 'yes' or tags.get('construction') or tags.get('proposed') or tags.get('access') == 'private':
        return 0
    if barrier:
        foot = tags.get('barrier') in ('bollard','cycle_barrier','stile','entrance','kerb','cattle_grid',None)
        road = tags.get('barrier') in ('entrance','cattle_grid','toll_booth',None)
        bike = road
    else:
        if kind not in SPEED and kind not in PATHS:
            return 0
        road = kind in SPEED and tags.get('service') not in ('driveway','parking_aisle','emergency_access')
        restricted = kind == 'motorway' or tags.get('motorroad') == 'yes' or tags.get('expressway') == 'yes'
        foot = not restricted and kind not in ('trunk','cycleway','bridleway','corridor') and tags.get('indoor') != 'yes'
        bike = road and not restricted
    # A public path or expressway isn't open to every mode. Where the
    # highway class excludes a mode, require explicit permission for it.
    def permitted(key, default):
        keys = [key]
        if default:
            if key != 'foot':
                keys.extend(['motor_vehicle','vehicle'])
            keys.append('access')
        return access(tags, keys, default)
    return (FOOT * permitted('foot', foot)
            | BIKE * permitted('motorcycle', bike)
            | CAR * permitted('motorcar', road))

def directions(tags):
    modes = allowed(tags)
    fwd = rev = modes
    default = 'yes' if tags.get('junction') == 'roundabout' or tags.get('highway') == 'motorway' else 'no'
    for bit, kind in [(FOOT,'foot'),(BIKE,'motorcycle'),(CAR,'motorcar')]:
        common = tags.get('oneway:motor_vehicle', tags.get('oneway:vehicle', tags.get('oneway', default)))
        oneway = tags.get('oneway:' + kind, common if bit != FOOT else 'no')
        if oneway in ('yes','true','1'):
            rev &= ~bit
        elif oneway in ('-1','reverse'):
            fwd &= ~bit
        elif oneway not in ('no','false','0') or tags.get('oneway:conditional'):
            fwd &= ~bit
            rev &= ~bit
        fields = [kind] if bit == FOOT else [kind,'motor_vehicle','vehicle']
        if any(tags.get(k + ':forward') in BLOCKED for k in fields):
            fwd &= ~bit
        if any(tags.get(k + ':backward') in BLOCKED for k in fields):
            rev &= ~bit
    return fwd, rev

def compile_graph(source, destination):
    coords, ids, blocks, names = [], {}, {}, {'':0}
    streets, edges, restrictions, signals = {}, [], [], set()
    def node(ref,y,x):
        if ref not in ids:
            ids[ref] = len(coords)
            coords.append((y,x))
            edges.append([])
        return ids[ref]
    for line in source:
        kind, *values = json.loads(line)
        if kind == 'header':
            bounds, stamp = values
        elif kind == 'point':
            ref, t = values
            if 'barrier' in t:
                blocks[ref] = allowed(t, True)
            if t.get('highway') == 'traffic_signals':
                signals.add(ref)
        elif kind == 'street':
            way,t,points = values
            fwd,rev = directions(t)
            if not (fwd | rev):
                continue
            speed = SPEED.get(t['highway'].removesuffix('_link'), 10)
            if re.fullmatch(r'[1-9][0-9]?', t.get('maxspeed','')):
                speed = min(speed, int(t['maxspeed']))
            name = t.get('name:en') or t.get('name') or t.get('ref') or ''
            label = names.setdefault(name,len(names))
            streets[way] = label
            for p,q in zip(points,points[1:]):
                mask = blocks.get(p[0],7) & blocks.get(q[0],7)
                a,b = node(*p),node(*q)
                if a == b:
                    continue
                for src,dst,allowed_modes,ref in [(a,b,fwd,q[0]),(b,a,rev,p[0])]:
                    if mask & allowed_modes:
                        flags = (mask & allowed_modes) | (8 if ref in signals else 0) | (speed << 4)
                        edges[src].append((dst, way, (label << 12) | flags))
        elif kind == 'turn':
            t, members = values
            for role, typ, start in members:
                if role != 'from' or start not in streets:
                    continue
                via = next(((typ, ref) for r,typ,ref in members if r=='via'),None)
                if not via:
                    continue
                for vehicle, bit in [('motorcycle',BIKE),('motorcar',CAR),('foot',FOOT)]:
                    if vehicle in t.get('except','').split(';'):
                        continue
                    restriction = t.get('restriction:'+vehicle)
                    if not restriction and bit != FOOT:
                        restriction = t.get('restriction:motor_vehicle') or t.get('restriction') or t.get('restriction:conditional')
                    if not restriction:
                        continue
                    if via[0] == 'n' and via[1] in ids:
                        for r,_,target in members:
                            if r=='to' and not (start == target and restriction=='no_u_turn'):
                                restrictions.append([ids[via[1]],start,target,bit,restriction.startswith('only_')])
                    elif via[0]=='w':
                        # Conservatively avoid the entry to restricted via-way turns.
                        restrictions.append([-1,start,via[1],bit,False])
    offsets, flat = array('I'), array('I')
    for outbound in edges:
        offsets.append(len(flat)//3)
        for edge in outbound:
            flat.extend(edge)
    offsets.append(len(flat)//3)
    meta = json.dumps(dict(date=stamp,bounds=bounds,names=list(names),turns=restrictions,nodes=len(coords)),
                      ensure_ascii=False,separators=(',',':')).encode()
    meta += b' ' * (-len(meta) % 4)
    assert sys.byteorder == 'little' and offsets.itemsize == 4
    with destination.open('wb') as raw, gzip.GzipFile(fileobj=raw,mode='wb',mtime=0,compresslevel=6) as out:
        out.write(len(meta).to_bytes(4,'little'))
        out.write(meta)
        out.write(array('i', (n for point in coords for n in point)))
        out.write(offsets)
        out.write(flat)
    print(len(coords),len(flat)//3,len(names),len(restrictions),destination.stat().st_size)

if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    city = sys.argv[1].lower() if len(sys.argv) > 1 else 'chennai'
    regions = json.loads((root / 'server/src/osm/regions.json').read_text())
    if city not in {name.lower() for name in regions}:
        raise ValueError('Unknown region')
    compile_graph(sys.stdin, root / 'server/src/osm/data' / (city+'.bin.gz'))
