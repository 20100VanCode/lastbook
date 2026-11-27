#!/usr/bin/env python3
"""Écrit le manifeste des packs RELIQUE (départements) et le SHA256SUMS.txt.

  python3 packaging/publish_packs_fr.py   # hôte par défaut : le Worker R2 de RELIQUE

Lit chaque `FR-*/manifest-fragment.json`, remplace l'hôte d'origine des fichiers par
`--base` (ou `RELIQUE_DOWNLOAD_BASE`), recalcule taille et SHA-256 depuis le fichier
présent, puis écrit :

  <out>/manifest-v1.json   ce que `packaging/release_manifest.py --packs` consomme
  <out>/SHA256SUMS.txt     une ligne « <sha256>  <nom> » par archive, pour publication

Le manifeste passe `engine/setup/manifest.validate` si l'hôte est autorisé
(`RELIQUE_DOWNLOAD_HOST` pour l'hôte RELIQUE).
"""
import argparse, hashlib, json, os, sys, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT)]


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


FRESH = False
CACHE = {}   # nom -> (taille, sha256) du manifeste précédent : on ne relit pas 13 Go pour rien


def stamp(entry, folder, base):
    """(entry, [lignes de somme]) : URL réécrite, taille relue ; SHA-256 recalculé si la taille a changé."""
    lines = []
    for f in entry.get('files') or []:
        src = folder / f['name']
        if not src.is_file():
            raise SystemExit(f'manquant: {src}')
        # on garde le dossier d'origine de l'URL (maps/, addresses/, packs/), on change l'hôte
        dossier = urllib.parse.urlsplit(f.get('url', '')).path.strip('/').split('/')[0] or 'maps'
        f['url'] = f'{base}/{dossier}/{f["name"]}'
        f['size'] = src.stat().st_size
        old = CACHE.get(f['name'])
        f['sha256'] = old[1] if old and old[0] == f['size'] and not FRESH else sha256(src)
        lines.append(f'{f["sha256"]}  {f["name"]}')
    return entry, lines


def names(root):
    """{'01': 'Ain', …} depuis la carte du site (tools/build_site_map_fr.py)."""
    t = (root / 'website-fr' / 'carte.js').read_text(encoding='utf-8')
    d = json.loads(t[t.index('=') + 1:].strip().rstrip(';'))
    return {x['c']: x['n'] for x in d['deps']}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--packs', default='/Volumes/EXTRADATA/RELIQUE/data/packs')
    ap.add_argument('--out', default='/Volumes/EXTRADATA/RELIQUE/data/release')
    ap.add_argument('--base', default=os.environ.get('RELIQUE_DOWNLOAD_BASE', 'https://relique-downloads.relique.workers.dev'))
    ap.add_argument('--library', default='/Volumes/EXTRADATA/RELIQUE/data/library-pack',
                    help='dossier de tools/build_library_pack_fr.py (bibliothèque Essentiel)')
    ap.add_argument('--fresh', action='store_true', help='recalculer toutes les sommes')
    a = ap.parse_args()
    global FRESH
    FRESH = a.fresh
    prev = Path(a.out) / 'manifest-v1.json'
    if prev.is_file():
        pm = json.loads(prev.read_text(encoding='utf-8'))
        for k in ('packs', 'maps', 'address_indexes'):
            for e in pm.get(k) or []:
                for f in e.get('files') or []:
                    CACHE[f['name']] = (f['size'], f['sha256'])
    noms = names(ROOT)

    packs_root, out = Path(a.packs), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    packs, maps, indexes, sums = [], [], [], []
    lib = Path(a.library)
    for p in json.loads((lib / 'manifest-fragment.json').read_text(encoding='utf-8'))['packs']:
        p, lines = stamp(p, lib, a.base)
        packs.append(p); sums += lines

    for folder in sorted(packs_root.glob('FR-*')):
        frag = folder / 'manifest-fragment.json'
        if not frag.is_file():
            print(f'  {folder.name}: pas de fragment, ignoré', flush=True)
            continue
        data = json.loads(frag.read_text(encoding='utf-8'))
        code = folder.name[3:]
        titre = f'{code} — {noms.get(code, "Département " + code)}'
        for m in data.get('maps') or []:
            m, lines = stamp(m, folder, a.base)
            m['title'] = titre
            maps.append(m); sums += lines
        for ai in data.get('address_indexes') or []:
            ai, lines = stamp(ai, folder, a.base)
            ai['title'] = titre
            indexes.append(ai); sums += lines
        print(f'  {folder.name}: carte + adresses', flush=True)

    import datetime
    manifest = {'version': 1, 'published': datetime.date.today().isoformat(), 'packs': packs,
                'maps': maps, 'address_indexes': indexes}
    (out / 'manifest-v1.json').write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    (out / 'SHA256SUMS.txt').write_text('\n'.join(sums) + '\n', encoding='utf-8')

    # l'hôte doit être en place AVANT l'import : ALLOWED_HOSTS se construit au chargement
    os.environ.setdefault('RELIQUE_DOWNLOAD_HOST', a.base.split('//', 1)[-1])
    from engine.setup import manifest as M
    ok = M.validate(json.loads((out / 'manifest-v1.json').read_text(encoding='utf-8'))) is not None
    print(f'\n{out / "manifest-v1.json"}: {len(packs)} bibliothèque(s), {len(maps)} cartes, {len(indexes)} index d’adresses, '
          f'{len(sums)} archives | validate: {"OK" if ok else "refusé"}')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
