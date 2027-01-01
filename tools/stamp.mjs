// Writes the list of app files and a version made from their contents into site/sw.js.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const site = new URL('../site/', import.meta.url);
const block = /\/\* stamp:start \*\/[^]*\/\* stamp:end \*\//;

export const stamped = () => {
  const files = readdirSync(site, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => pathToFileURL(`${f.parentPath}/${f.name}`).href.slice(site.href.length))
    .filter((f) => f !== 'sw.js')
    .sort();
  const worker = readFileSync(new URL('sw.js', site), 'utf8').replace(block, '/* stamp:start */\n/* stamp:end */');
  const hash = createHash('sha256').update(worker);
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, site)));
  const list = files.map((f) => `  '${f === 'index.html' ? './' : f}',`).join('\n');
  const text = `/* stamp:start */\nconst VERSION = '${hash.digest('hex').slice(0, 12)}';\nconst FILES = [\n${list}\n];\n/* stamp:end */`;
  return worker.replace(block, text);
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(new URL('sw.js', site), stamped());
