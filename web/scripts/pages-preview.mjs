#!/usr/bin/env node
// shared: pages-preview v1.0.0 (tamer196/tamer196.github.io/shared)
// Usage: node scripts/pages-preview.mjs --dir <build dir> --base /<repo>/ --port 4173 [--host 127.0.0.1]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: 'dist' },
    base: { type: 'string', default: '/' },
    port: { type: 'string', default: '4173' },
    host: { type: 'string', default: '127.0.0.1' }, // loopback only; pass --host 0.0.0.0 to reach it from another machine
  },
});
const root = resolve(values.dir);
const base = values.base.endsWith('/') ? values.base : `${values.base}/`;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.yaml': 'text/yaml', '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.map': 'application/json',
};

async function resolveFile(path) {
  try {
    const info = await stat(path);
    return info.isDirectory() ? resolveFile(join(path, 'index.html')) : path;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('400 Bad Request');
  }
  const redirect = (location) => {
    res.writeHead(301, { Location: location });
    res.end();
  };
  if (base !== '/' && pathname === base.slice(0, -1)) return redirect(base);
  let found = null;
  if (pathname.startsWith(base)) {
    const target = normalize(join(root, pathname.slice(base.length)));
    if (target === root || target.startsWith(root + sep)) {
      // Like GitHub Pages and nginx: a folder without a trailing slash is redirected to the slash form.
      const info = await stat(target).catch(() => null);
      if (info?.isDirectory() && !pathname.endsWith('/')) {
        const url = new URL(req.url, 'http://localhost');
        return redirect(`/${url.pathname.replace(/^\/+/, '')}/${url.search}`); // leading slashes collapsed: no open redirect
      }
      found = await resolveFile(target);
    }
  }
  const path = found ?? join(root, '404.html');
  try {
    const body = await readFile(path);
    res.writeHead(found ? 200 : 404, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
}).listen(Number(values.port), values.host, () => {
  console.log(`pages-preview listening on http://${values.host}:${values.port}${base}`);
});
