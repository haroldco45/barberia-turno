// Servidor local de prueba: sirve la app y la API con datos en disco (no se sube a Netlify)
import http from 'node:http'; import fs from 'node:fs/promises'; import path from 'node:path';
process.env.LOCAL_BLOBS = process.env.LOCAL_BLOBS || path.resolve('.datos-prueba');
const api = (await import(path.resolve('netlify/functions/api.mjs'))).default;
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.png': 'image/png' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    let body = ''; for await (const ch of req) body += ch;
    const r = await api(new Request('http://x' + req.url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? body : undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
  }
  const f = path.join('.', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  try { const d = await fs.readFile(f); res.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end('no'); }
}).listen(process.env.PORT || 8787, () => console.log('ok'));
