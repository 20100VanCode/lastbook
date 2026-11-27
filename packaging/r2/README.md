# Hébergement des paquets RELIQUE — Cloudflare R2

- Compte Cloudflare `20100vancode@gmail.com`, bucket **`relique-packs`** (WEUR).
- Worker **`relique-downloads`** lié au bucket (`PACKS`), publié sur
  `https://relique-downloads.relique.workers.dev`. Ne sert que `maps/`, `addresses/`,
  `release/` en GET/HEAD, avec `Range` (206) pour la reprise des téléchargements.
  Source : `worker.js` ici.
- Envoi : `wrangler login` (OAuth), puis
  `python3 tools/upload_r2_fr.py --data /Volumes/EXTRADATA/RELIQUE/data --jobs 1`.
  **Un seul wrangler à la fois** : le jeton OAuth tourne à chaque rafraîchissement, des
  envois parallèles se l'arrachent et tous échouent en « non-interactive environment ».
- Pas de domaine propre : la zone DNS de 20100vancode.com est chez Vercel ; un domaine
  personnalisé R2/Worker exige une zone Cloudflare.
