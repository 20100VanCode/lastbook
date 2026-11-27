// RELIQUE — Worker de téléchargement : sert le bucket R2 `relique-packs` (liaison PACKS).
// GET/HEAD uniquement, clés maps/ addresses/ release/ app/ packs/, Range (206) pour la reprise.
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Méthode non permise', { status: 405, headers: { allow: 'GET, HEAD' } });
    const key = decodeURIComponent(url.pathname.slice(1));
    if (!/^(maps|addresses|release|app|packs)\/[A-Za-z0-9._-]+$/.test(key)) return new Response('RELIQUE — téléchargements. https://relique.20100vancode.com', { status: key ? 404 : 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const range = req.headers.get('range');
    const obj = req.method === 'HEAD' ? await env.PACKS.head(key) : await env.PACKS.get(key, { range: req.headers, onlyIf: req.headers });
    if (!obj) return new Response('Introuvable', { status: 404 });
    const h = new Headers();
    obj.writeHttpMetadata(h);
    h.set('etag', obj.httpEtag);
    h.set('accept-ranges', 'bytes');
    h.set('cache-control', key.startsWith('release/') ? 'public, max-age=300' : 'public, max-age=86400');
    h.set('access-control-allow-origin', '*');
    if (key.startsWith('app/')) h.set('content-disposition', 'attachment; filename="' + key.slice(4) + '"');
    if (!('body' in obj) || !obj.body) { h.set('content-length', String(obj.size)); return new Response(null, { status: req.method === 'HEAD' ? 200 : 304, headers: h }); }
    if (range && obj.range) {
      const o = obj.range.offset ?? (obj.size - obj.range.suffix), l = obj.range.length ?? (obj.size - o);
      h.set('content-range', 'bytes ' + o + '-' + (o + l - 1) + '/' + obj.size);
      h.set('content-length', String(l));
      return new Response(obj.body, { status: 206, headers: h });
    }
    h.set('content-length', String(obj.size));
    return new Response(obj.body, { headers: h });
  }
};
