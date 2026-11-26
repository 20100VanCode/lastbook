#!/usr/bin/env python3
"""Trame de la carte du site vitrine (website-fr/data.js).

Un point par maille, chaque point rattaché à son département. Métropole + Corse à
l'échelle commune, les cinq DROM en cartouches, chacun à sa propre échelle (comme sur
une carte de France classique). Les tailles de paquets viennent du manifeste publié.

  derived/buildenv/bin/python tools/build_site_map_fr.py \
      --geojson ../data/departements-avec-outre-mer.geojson \
      --manifest ../data/release/manifest-v1.json --out website-fr/data.js

Source des contours : france-geojson (G. David), dérivé d'ADMIN EXPRESS IGN, Licence Ouverte.
"""
import argparse, json, math
from shapely.geometry import shape, Point
from shapely.prepared import prep

DROM = ['971', '972', '973', '974', '976']


def proj(geom, lat0):
    import shapely
    k = math.cos(math.radians(lat0))
    return shapely.transform(geom, lambda c: c * [k, -1])


def trame(geoms, box, cols):
    """geoms: [(idx, geom projeté)], box: (x, y, w, h) cible normalisée. Renvoie [x,y,idx] + pas."""
    minx = min(g.bounds[0] for _, g in geoms); miny = min(g.bounds[1] for _, g in geoms)
    maxx = max(g.bounds[2] for _, g in geoms); maxy = max(g.bounds[3] for _, g in geoms)
    bx, by, bw, bh = box
    s = min(bw / (maxx - minx), bh / (maxy - miny))
    ox = bx + (bw - (maxx - minx) * s) / 2; oy = by + (bh - (maxy - miny) * s) / 2
    pas = max(maxx - minx, maxy - miny) / cols
    prepared = [(i, g, prep(g)) for i, g in geoms]
    pts, vus = [], set()
    j, y = 0, miny + pas / 2
    while y < maxy:
        x = minx + pas / 2 + (pas / 2 if j % 2 else 0)
        while x < maxx:
            p = Point(x, y)
            for i, g, pg in prepared:
                if pg.contains(p):
                    pts.append([round(ox + (x - minx) * s, 4), round(oy + (y - miny) * s, 4), i]); vus.add(i)
                    break
            x += pas
        y += pas * 0.866; j += 1
    for i, g, _ in prepared:  # un département plus petit que la maille garde son point
        if i not in vus:
            c = g.representative_point()
            pts.append([round(ox + (c.x - minx) * s, 4), round(oy + (c.y - miny) * s, 4), i])
    return pts, round(pas * s, 5), [round(v, 4) for v in (ox, oy, (maxx - minx) * s, (maxy - miny) * s)]


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--geojson', required=True); a.add_argument('--manifest', required=True)
    a.add_argument('--out', required=True); a.add_argument('--cols', type=int, default=50)
    o = a.parse_args()
    feats = json.load(open(o.geojson))['features']
    feats.sort(key=lambda f: (f['properties']['code'] in DROM,
                             float(f['properties']['code'].replace('2A', '20.1').replace('2B', '20.2'))))
    packs = {p['id']: p for p in json.load(open(o.manifest))['packs']}
    deps = []
    for f in feats:
        c = f['properties']['code']; p = packs.get('FR-' + c, {})
        deps.append({'c': c, 'n': f['properties']['nom'],
                     'z': sum(x['size'] for x in p.get('files', [])), 'i': p.get('installed_bytes', 0)})
    assert len(deps) == 101, len(deps)
    metro = [(i, proj(shape(f['geometry']), 46.5)) for i, f in enumerate(feats) if f['properties']['code'] not in DROM]
    pts, pas, _ = trame(metro, (0, 0, 1, 1), o.cols)
    hm = max(p[1] for p in pts) + pas
    groupes = [{'pas': pas, 'pts': pts}]
    gap, n = 0.025, len(DROM); bw = (1 - gap * (n - 1)) / n; by = hm + 0.05; bh = bw
    cartouches = []
    for k, code in enumerate(DROM):
        i = next(i for i, f in enumerate(feats) if f['properties']['code'] == code)
        g = shape(feats[i]['geometry']); lat = g.centroid.y
        bx = k * (bw + gap); pad = bw * 0.12
        p2, pas2, _ = trame([(i, proj(g, lat))], (bx + pad, by + pad, bw - 2 * pad, bh - 2 * pad * 1.6), 13)
        groupes.append({'pas': pas2, 'pts': p2})
        cartouches.append({'i': i, 'b': [round(bx, 4), round(by, 4), round(bw, 4), round(bh, 4)]})
    data = {'h': round(by + bh, 4), 'deps': deps, 'groupes': groupes, 'cartouches': cartouches}
    total = sum(len(g['pts']) for g in groupes)
    with open(o.out, 'w') as fh:
        fh.write("/* RELIQUE — trame de la carte du site : un point par maille, rattaché à son département.\n"
                 "   Généré par tools/build_site_map_fr.py (contours ADMIN EXPRESS IGN via france-geojson, Licence Ouverte). */\n")
        fh.write('window.RELIQUE_CARTE=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'{o.out}: {total} points, {len(deps)} départements, hauteur {data["h"]}')


if __name__ == '__main__':
    main()
