// Local dev server: serves public/ with clean URLs, the vercel.json rewrites, and /api/* handlers.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname;
const PORT = +process.env.PORT || 3000;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.mp3': 'audio/mpeg' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      const mod = await import(pathToFileURL(join(root, `${url.pathname}.js`)).href);
      const chunks = []; for await (const c of req) chunks.push(c);
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
      const r = await mod.default.fetch(new Request(url, { method: req.method, headers: req.headers, body }));
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    // Mirrors the vercel.json rewrites. Open http://liuk.localhost:PORT to act as lifeinukready.co.uk.
    const liuk = (req.headers.host || '').startsWith('liuk.');
    const seo = { '/robots.txt': 'robots.txt', '/sitemap.xml': 'sitemap.xml', '/llms.txt': 'llms.txt' }[url.pathname];
    let p = url.pathname === '/' ? (liuk ? '/life-in-the-uk-test' : '/bytespire-home') : seo ? `/seo/${liuk ? 'liuk' : 'bytespire'}-${seo}` : url.pathname;
    if (!extname(p)) p += '.html';
    let file = join(root, 'public', p);
    try { await stat(file); } catch { file = join(root, 'public', '/life-in-the-uk-test', p); await stat(file); }
    const buf = await readFile(file), type = types[extname(file)] || 'application/octet-stream';
    // Byte ranges like Vercel, so audio players can read the duration and seek.
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m) {
      const start = m[1] ? +m[1] : buf.length - +m[2], end = m[1] && m[2] ? Math.min(+m[2], buf.length - 1) : buf.length - 1;
      res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${buf.length}`, 'content-length': end - start + 1 });
      return res.end(buf.subarray(start, end + 1));
    }
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': buf.length });
    res.end(buf);
  } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ERR_MODULE_NOT_FOUND') console.error(e);
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found');
  }
}).listen(PORT, () => console.log(`Bytespire dev server on http://localhost:${PORT}`));
