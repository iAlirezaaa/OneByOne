import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const portIndex=process.argv.indexOf('--port');
const port=Number(portIndex>=0?process.argv[portIndex+1]:process.env.PORT||3000);
const hostIndex=process.argv.indexOf('--host');
const host=hostIndex>=0?process.argv[hostIndex+1]:'0.0.0.0';
const mime = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.webmanifest':'application/manifest+json', '.woff2':'font/woff2', '.png':'image/png', '.svg':'image/svg+xml', '.pdf':'application/pdf', '.zip':'application/zip', '.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.txt':'text/plain; charset=utf-8' };
http.createServer((req, res) => {
  let route;
  try { route = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  const filename = path.resolve(root, '.' + (route.endsWith('/') ? route + 'index.html' : route));
  if (!filename.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(filename, (err, data) => { if (err) { res.writeHead(404).end('Not found'); return; } res.writeHead(200, {'Content-Type': mime[path.extname(filename)] || 'application/octet-stream', 'Cache-Control':'no-store'}); res.end(data); });
}).listen(port, host, () => console.log(`OneByOne preview ready on ${host}:${port}.`));
