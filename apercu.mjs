// Petit serveur local pour regarder public/ : node apercu.mjs, puis http://localhost:4173
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };
createServer(async (q, r) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const f = await readFile(join(import.meta.dirname, 'public', p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(f); } catch { r.writeHead(404, { 'content-type': TYPES['.html'] }).end(await readFile(join(import.meta.dirname, 'public/404.html')).catch(() => '404')); }
}).listen(process.env.PORT ?? 4173, '127.0.0.1');
