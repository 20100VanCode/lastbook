#!/usr/bin/env python3
"""La marque RELIQUE — les yeux-livre — en une seule géométrie.

Deux pages d'un livre ouvert dessinées comme deux yeux plissés (pupille triangulaire),
posées sur une couverture en V. Vecteur (SVG, courbes exactes) et raster (PNG via Pillow,
courbes aplaties, suréchantillonnage x4) sortent de la même géométrie : ils concordent.

    python3 brand/make_logo.py

Écrit :
  brand/relique-mark.svg, website-fr/logo.svg    la marque seule (papier sur transparent)
  website-fr/favicon.svg, web/favicon.svg        carré encre, trait épaissi pour 16 px
  website-fr/icon.svg, web/icon.svg              512 px : carré encre, disque tramé, marque
  website-fr/icon-{192,512}.png, web/icon-{192,512}.png
  packaging/icon/relique-1024.png                maître de l'icône d'application (grille macOS)
  packaging/Lastbook.icns, packaging/icon/Lastbook.ico   icônes natives (iconutil sur Mac)

Remplace, pour RELIQUE, l'icône Lastbook de packaging/icon/make_icons.py : ne pas relancer
ce dernier, il réécrirait web/icon.svg avec l'ancienne image.
"""
from pathlib import Path
import math, shutil, subprocess, tempfile

INK, PAPER, DOT = '#111111', '#f2efe7', '#33322e'

# géométrie, repère 128 × 80 ; l'œil droit est le miroir x → 128 - x
EYE = [('M', (3, 22)), ('C', (26, 21), (46, 31), (63, 52)), ('Q', (36, 46), (9, 49)), ('Q', (0, 38), (3, 22))]
PUPIL = [(27, 30), (50, 43.5), (34, 46.5)]          # site et grandes tailles
PUPIL_SMALL = [(26, 29), (50, 43.5), (33, 47)]      # favicon : pupille un peu plus ouverte
COVER = [('M', (5, 56)), ('Q', (36, 51), (60, 60)), ('L', (64, 64.5)), ('L', (68, 60)), ('Q', (92, 51), (123, 56))]
COVER_SMALL = [('M', (5, 57)), ('Q', (36, 52), (60, 61)), ('L', (64, 65.5)), ('L', (68, 61)), ('Q', (92, 52), (123, 57))]


def d_of(segs, close=False):
    d = ' '.join(s[0] + ' '.join(f'{x:g} {y:g}' for x, y in s[1:]) for s in segs)
    return d + (' Z' if close else '')


def flatten(segs, n=24):
    pts, cur = [], None
    for s in segs:
        k = s[0]
        if k in 'ML':
            cur = s[1]; pts.append(cur)
        elif k == 'Q':
            (cx, cy), (x, y) = s[1], s[2]; x0, y0 = cur
            for i in range(1, n + 1):
                t = i / n; u = 1 - t
                pts.append((u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y))
            cur = (x, y)
        elif k == 'C':
            (ax, ay), (bx, by), (x, y) = s[1], s[2], s[3]; x0, y0 = cur
            for i in range(1, n + 1):
                t = i / n; u = 1 - t
                pts.append((u**3 * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t**3 * x,
                            u**3 * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t**3 * y))
            cur = (x, y)
    return pts


def mirror(pts):
    return [(128 - x, y) for x, y in pts]


def mark_svg(mid, pupil, cover, stroke, fill=PAPER):
    eye = d_of(EYE, close=True)
    pd = 'M' + ' L'.join(f'{x:g} {y:g}' for x, y in pupil) + ' Z'
    return (f'<mask id="{mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="128" height="80">'
            f'<rect width="128" height="80" fill="#fff"/><path d="{pd}"/><path d="{pd}" transform="matrix(-1 0 0 1 128 0)"/></mask>'
            f'<g fill="{fill}" mask="url(#{mid})"><path d="{eye}"/><path d="{eye}" transform="matrix(-1 0 0 1 128 0)"/></g>'
            f'<path d="{d_of(cover)}" fill="none" stroke="{fill}" stroke-width="{stroke:g}" stroke-linecap="round" stroke-linejoin="round"/>')


def halftone(size=512, r_disc=200, step=17):
    c = size / 2
    for j in range(-12, 13):
        for i in range(-12, 13):
            x = c + i * step + (step / 2 if j % 2 else 0); y = c + j * step * 0.866
            d = math.hypot(x - c, y - c)
            if d < r_disc:
                yield x, y, 2.6 * (1 - d / r_disc) ** .6 + .4


def svg_logo():
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 16 128 54" role="img" aria-label="RELIQUE">'
            + mark_svg('p', PUPIL, COVER, 3.4) + '</svg>\n')


def svg_favicon():
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="RELIQUE">'
            f'<rect width="64" height="64" rx="12" fill="{INK}"/><g transform="translate(5 13) scale(.4219)">'
            + mark_svg('p', PUPIL_SMALL, COVER_SMALL, 5.5) + '</g></svg>\n')


def svg_icon():
    dots = ''.join(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.2f}"/>' for x, y, r in halftone())
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="RELIQUE">'
            f'<rect width="512" height="512" rx="26" fill="{INK}"/><g fill="{DOT}">{dots}</g>'
            '<g transform="translate(76 135) scale(2.8125)">' + mark_svg('p', PUPIL, COVER, 3.4) + '</g></svg>\n')


def png_icon(px, out, tile_box=None, radius=26 / 512):
    """Icône raster. tile_box = (x, y, côté) en fraction de px : grille macOS (tuile 824/1024)."""
    from PIL import Image, ImageDraw
    ss = 4; S = px * ss
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    bx, by, bs = tile_box or (0, 0, 1)
    ox, oy, side = bx * S, by * S, bs * S
    d.rounded_rectangle([ox, oy, ox + side - 1, oy + side - 1], radius=int(radius * side), fill=INK)
    k = side / 512
    for x, y, r in halftone():
        d.ellipse([ox + (x - r) * k, oy + (y - r) * k, ox + (x + r) * k, oy + (y + r) * k], fill=DOT)
    m = 2.8125 * k; mx, my = ox + 76 * k, oy + 135 * k
    T = lambda pts: [(mx + x * m, my + y * m) for x, y in pts]
    eye = flatten(EYE)
    for e, pu in ((eye, PUPIL), (mirror(eye), mirror(PUPIL))):
        d.polygon(T(e), fill=PAPER); d.polygon(T(pu), fill=INK)
    line = T(flatten(COVER)); w = 3.4 * m
    d.line(line, fill=PAPER, width=int(round(w)), joint='curve')
    for x, y in (line[0], line[-1]):
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=PAPER)
    im.resize((px, px), Image.LANCZOS).save(out, optimize=True)


def native(root):
    from PIL import Image
    master = root / 'packaging' / 'icon' / 'relique-1024.png'
    png_icon(1024, master, tile_box=(100 / 1024, 100 / 1024, 824 / 1024), radius=185 / 824)
    flat = Path(tempfile.mkdtemp()) / 'flat.png'
    png_icon(1024, flat, tile_box=(20 / 1024, 20 / 1024, 984 / 1024), radius=0.2)
    Image.open(flat).save(root / 'packaging' / 'icon' / 'Lastbook.ico',
                          sizes=[(s, s) for s in (16, 20, 24, 32, 40, 48, 64, 128, 256)])
    if shutil.which('iconutil'):
        img = Image.open(master)
        with tempfile.TemporaryDirectory() as t:
            d = Path(t) / 'relique.iconset'; d.mkdir()
            for s in (16, 32, 128, 256, 512):
                img.resize((s, s), Image.LANCZOS).save(d / f'icon_{s}x{s}.png')
                img.resize((s * 2, s * 2), Image.LANCZOS).save(d / f'icon_{s}x{s}@2x.png')
            subprocess.run(['iconutil', '-c', 'icns', str(d), '-o', str(root / 'packaging' / 'Lastbook.icns')], check=True)


if __name__ == '__main__':
    here = Path(__file__).resolve().parent
    root = here.parent
    (here / 'relique-mark.svg').write_text(svg_logo(), encoding='utf-8')
    (root / 'website-fr' / 'logo.svg').write_text(svg_logo(), encoding='utf-8')
    for base in (root / 'web', root / 'website-fr'):
        (base / 'favicon.svg').write_text(svg_favicon(), encoding='utf-8')
        (base / 'icon.svg').write_text(svg_icon(), encoding='utf-8')
        for s in (192, 512):
            png_icon(s, base / f'icon-{s}.png')
    native(root)
    print('marque, favicons, icônes 192/512, maître 1024, Lastbook.icns, Lastbook.ico')
