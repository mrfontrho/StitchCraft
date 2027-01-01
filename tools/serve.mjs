// Serves site/ under /StitchCraft/, the same kind of subpath GitHub Pages uses.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

const site = new URL('../site/', import.meta.url);
const TYPES = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};

/** `change(path, body)` lets a test serve an altered file. */
export const createSite = (change = (_, body) => body) =>
  createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (!pathname.startsWith('/StitchCraft/')) return res.writeHead(404).end('Not found');
    const path = normalize(decodeURIComponent(pathname.slice('/StitchCraft/'.length)) || 'index.html');
    try {
      if (path.startsWith('..')) throw new Error('outside the site');
      const body = change(path, await readFile(new URL(path, site)));
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = process.env.PORT || 4173;
  createSite().listen(port, () => console.log(`http://localhost:${port}/StitchCraft/`));
}
