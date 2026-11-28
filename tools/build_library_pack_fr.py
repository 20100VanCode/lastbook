#!/usr/bin/env python3
"""Construit la bibliothèque RELIQUE « Essentiel » : le paquet que le setup installe en premier.

  python3 tools/build_library_pack_fr.py [--out /Volumes/EXTRADATA/RELIQUE/data/library-pack]

Contenu : les sources françaises de content-fr/ (documents et médias, catalogue + index plein texte,
par content-fr/build.py). Pas de carte : le département choisi dans le setup apporte la sienne
(un paquet de carte est autonome et remplace celle de la bibliothèque).

Écrit dans --out :
  LastbookData/                  l'arbre installé (pack.json, pack-manifest.tsv, library-data/)
  Lastbook-Essentiel-FR-<horodatage>.zip l'archive publiée, sans écraser les versions installées
  manifest-fragment.json         l'entrée `packs` du manifeste (taille, SHA-256, octets installés)

L'archive est relue par le code du setup (install.check_zip puis unpack) avant d'être déclarée bonne.
Lancer avec le python3 système : engine/library.py a besoin de pypdfium2.
"""
import argparse, datetime, hashlib, json, os, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT)]
PACK_ID = 'essentiel'
ZIP_NAME = 'Lastbook-Essentiel-FR-' + datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '.zip'
REVISION = 'fr-' + datetime.date.today().isoformat()


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out', default='/Volumes/EXTRADATA/RELIQUE/data/library-pack')
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    data = out / 'LastbookData'
    subprocess.run([sys.executable, str(ROOT / 'content-fr' / 'build.py'), '--out', str(data)], check=True)
    lib = data / 'library-data'
    for junk in list(lib.rglob('._*')) + list(lib.glob('*.lock')):
        junk.unlink(missing_ok=True)
    catalog = json.loads((lib / 'catalog.json').read_text(encoding='utf-8'))
    records = catalog.get('records', catalog) if isinstance(catalog, dict) else catalog
    kinds = {}
    for r in records if isinstance(records, list) else []:
        kinds[r.get('kind', '?')] = kinds.get(r.get('kind', '?'), 0) + 1
    info = {'name': PACK_ID, 'size': PACK_ID, 'map': None, 'built': datetime.date.today().isoformat(),
            'content_revision': REVISION, 'add_ons': [], 'counts': kinds, 'known_gaps': [], 'incomplete': 0}
    (data / 'pack.json').write_text(json.dumps(info, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    rows = ['path\tbytes\tsha256\thow\tchanges']
    files = sorted(p for p in data.rglob('*') if p.is_file() and p.name != 'pack-manifest.tsv')
    for p in files:
        rows.append(f'{p.relative_to(data).as_posix()}\t{p.stat().st_size}\t{sha256(p)}\tcopied\t')
    (data / 'pack-manifest.tsv').write_text('\n'.join(rows) + '\n', encoding='utf-8')

    z = out / ZIP_NAME
    z.unlink(missing_ok=True)
    installed = 0
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for p in sorted(p for p in data.rglob('*') if p.is_file()):
            zf.write(p, 'LastbookData/' + p.relative_to(data).as_posix())
            installed += p.stat().st_size

    # relu par le setup lui-même
    from engine.setup import install
    install.check_zip(z, installed)
    with tempfile.TemporaryDirectory() as t:
        lib2 = install.unpack(z, Path(t) / 'u', installed, type('C', (), {'check': lambda self: None})(), lambda d, n: None)
        if not install.is_library(lib2):
            raise SystemExit('le paquet déballé n’est pas une bibliothèque')

    frag = {'packs': [{'id': PACK_ID, 'title': 'Essentiel',
                       'summary': 'Les quatorze guides en français, leurs documents sources et deux vidéos hors ligne, consultables sans réseau.',
                       'records': sum(kinds.values()), 'installed_bytes': installed, 'available': True, 'revision': REVISION,
                       'map': None,
                       'files': [{'name': ZIP_NAME, 'url': f'https://relique-downloads.relique.workers.dev/packs/{ZIP_NAME}',
                                  'size': z.stat().st_size, 'sha256': sha256(z), 'kind': 'zip'}]}]}
    (out / 'manifest-fragment.json').write_text(json.dumps(frag, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'{z}: {z.stat().st_size / 1e6:.1f} Mo, {installed / 1e6:.1f} Mo installés, {sum(kinds.values())} notices, vérifié par le setup')


if __name__ == '__main__':
    main()
