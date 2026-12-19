import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/vnd.microsoft.icon', '.mp4': 'video/mp4' };
const allowed = new Set(['index.html', 'app.mjs', 'library.mjs', 'discovery.mjs', 'media-store.mjs', 'style.css', 'sw.js', 'manifest.webmanifest']);
export function makeServer() {
  return createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const name = pathname === '/' ? 'index.html' : pathname.slice(1);
      if (!['GET', 'HEAD'].includes(req.method) || (!allowed.has(name) && !/^(assets|media)\/[a-zA-Z0-9._-]+$/.test(name))) throw new Error('Not found');
      const file = resolve(root, name);
      if (!file.startsWith(resolve(root) + sep)) throw new Error('Not found');
      const size = (await stat(file)).size;
      const headers = { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
      const range = req.headers.range;
      let start = 0, end = size - 1, status = 200;
      if (range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(range);
        if (!match || Number(match[1]) >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); res.end(); return; }
        start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        if (end < start) { res.writeHead(416); res.end(); return; }
        status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      }
      headers['Content-Length'] = end - start + 1;
      res.writeHead(status, headers);
      res.end(req.method === 'HEAD' ? undefined : (await readFile(file)).subarray(start, end + 1));
    } catch { if (!res.headersSent) res.writeHead(404); res.end('Not found'); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  makeServer().listen(port, '127.0.0.1', () => console.log(`FrameShelf is available at http://127.0.0.1:${port}`));
}
