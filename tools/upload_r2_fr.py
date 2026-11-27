#!/usr/bin/env python3
"""Envoie les archives du manifeste RELIQUE dans le bucket R2 (wrangler, connecté par OAuth).

  python3 tools/upload_r2_fr.py --data /Volumes/EXTRADATA/RELIQUE/data [--jobs 3]

Reprise : chaque archive envoyée est notée dans data/release/r2-envoyes.txt (nom + sha256) ;
une relance ne renvoie que le reste. Le manifeste et les sommes partent en dernier, une fois
toutes les archives en place : un client ne voit jamais une URL qui répond 404.
"""
import argparse, json, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

BUCKET = 'relique-packs'


def put(key, path, ctype):
    cmd = ['npx', '-y', 'wrangler@4', 'r2', 'object', 'put', f'{BUCKET}/{key}', '--file', str(path),
           '--content-type', ctype, '--remote']
    for essai in range(4):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0:
            return True
        err = (r.stderr or r.stdout).strip().splitlines()[-1:] or ['?']
        print(f'  essai {essai + 1} raté pour {key} : {err[0]}', flush=True)
    return False


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--data', required=True); a.add_argument('--jobs', type=int, default=3)
    o = a.parse_args()
    data = Path(o.data); rel = data / 'release'
    m = json.loads((rel / 'manifest-v1.json').read_text(encoding='utf-8'))
    journal = rel / 'r2-envoyes.txt'
    faits = set(journal.read_text().split('\n')) if journal.exists() else set()
    index = {p.name: p for p in (data / 'packs').rglob('*.zip') if not p.name.startswith('._')}
    todo = []
    for k in ('packs', 'address_indexes'):
        for p in m[k]:
            for f in p['files']:
                key = f['url'].split('/', 3)[3]
                if f"{f['name']} {f['sha256']}" not in faits:
                    todo.append((key, index[f['name']], f))
    print(f'{len(todo)} archives à envoyer ({sum(t[2]["size"] for t in todo) / 1e9:.2f} Go)', flush=True)
    verrou, n, echecs = threading.Lock(), [0], []

    def un(t):
        key, path, f = t
        ok = put(key, path, 'application/zip')
        with verrou:
            n[0] += 1
            if ok:
                with journal.open('a') as fh:
                    fh.write(f"{f['name']} {f['sha256']}\n")
            else:
                echecs.append(key)
            print(f'[{n[0]}/{len(todo)}] {"ok" if ok else "ÉCHEC"} {key}', flush=True)

    with ThreadPoolExecutor(o.jobs) as ex:
        list(ex.map(un, todo))
    if echecs:
        print(f'{len(echecs)} échecs — relancer le script', flush=True)
        return 1
    for name, ct in (('SHA256SUMS.txt', 'text/plain; charset=utf-8'), ('manifest-v1.json', 'application/json')):
        if not put(f'release/{name}', rel / name, ct):
            return 1
    print('terminé : archives, sommes et manifeste en ligne', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
