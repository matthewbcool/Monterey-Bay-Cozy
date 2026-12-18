"""Clip the two OSM map exports and sample the USGS float TIFF in Gym metres.
Run from the checkout with Python 3 + Pillow. See docs/pacific-grove-west.md.
"""
import argparse
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET
from PIL import Image

origin = [-121.91685, 36.6256]
metres = math.pi * 6371008.8 / 180
east = metres * math.cos(math.radians(origin[1]))
# Disjoint 15 m grid patches join the Caledonia and waterfront cuts.
patches = [[-1450, -240, -940, 690], [-940, -105, -775, 690],
           [-775, 0, -610, 690], [-610, 90, -430, 690], [-430, 450, -145, 690]]


def clip(points, bounds, closed):
    for axis, edge, sign in [(0, bounds[0], 1), (1, bounds[1], 1),
                             (0, bounds[2], -1), (1, bounds[3], -1)]:
        result = []
        for i, point in enumerate(points):
            prev = points[i-1]
            a = (prev[axis]-edge)*sign
            b = (point[axis]-edge)*sign
            if (closed or i) and a*b < 0:
                result.append([round(u + a/(a-b)*(v-u), 2) for u, v in zip(prev, point)])
            if b >= 0:
                result.append(point)
        points = result
    return points


def extract(files):
    ways = {}
    for file in files:
        root = ET.parse(file).getroot()
        nodes = {n.get('id'): [round((float(n.get('lon'))-origin[0])*east, 2),
                               round((origin[1]-float(n.get('lat')))*metres, 2)]
                 for n in root.findall('node')}
        for w in root.findall('way'):
            ways[w.get('id')] = ([nodes[n.get('ref')] for n in w.findall('nd')],
                                 {t.get('k'): t.get('v') for t in w.findall('tag')})
    roads, buildings = [], []
    for key, (points, tags) in ways.items():
        road = tags.get('highway')
        if road in ('secondary', 'tertiary', 'residential', 'unclassified', 'living_street') or key == '863646920':
            for a, b in zip(points, points[1:]):
                for bounds in patches:
                    segment = clip([a, b], bounds, False)
                    if len(segment) == 2 and math.dist(*segment) > .05:
                        roads.append(dict(id=int(key), kind=road, name=tags.get('name',''), points=segment))
        if 'building' in tags and points[0] == points[-1]:
            for bounds in patches:
                ring = clip(points[:-1], bounds, True)
                if len(ring) >= 3:
                    levels = tags.get('building:levels', '')
                    buildings.append(dict(id=int(key), levels=int(levels) if levels.isdigit() else 0, points=ring))
    return dict(roads=roads, buildings=buildings, sanctuary=dict(id=36809605, points=ways['36809605'][0][:-1]))


def elevations(file):
    raster = Image.open(file)
    dx, dy, _ = raster.tag_v2[33550]
    west, north = raster.tag_v2[33922][3:5]
    def sample(x, z):
        u = ((origin[0] + x/east)-west)/dx - .5
        v = (north - (origin[1] - z/metres))/dy - .5
        i, j = math.floor(u), math.floor(v)
        value = sum(raster.getpixel((i+a, j+b))*(1-abs(u-i-a))*(1-abs(v-j-b))
                    for a in range(2) for b in range(2))
        assert 0 < value < 150
        return round(value, 2)
    return [[sample(x,z) for x in range(-1450,-144,15)] for z in range(-240,691,15)]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('south')
    parser.add_argument('north')
    parser.add_argument('tiff')
    parser.add_argument('--downloaded', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    data = dict(origin=origin, patches=patches, step=15, downloaded=args.downloaded,
                source='OpenStreetMap contributors (ODbL 1.0), USGS 3DEP',
                elevations=elevations(args.tiff), **extract([args.south, args.north]))
    Path(args.output).write_text(json.dumps(data,separators=(',', ':'))+'\n')
    print(len(data['buildings']), 'building parts,', len(data['roads']), 'road and trail segments')
