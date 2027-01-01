// Checks on the files that get published.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { stamped } from '../../tools/stamp.mjs';

const site = new URL('../../site/', import.meta.url);
const read = (path) => readFileSync(new URL(path, site), 'utf8');

test('the service worker lists every file and has a current version (run npm run stamp)', () => {
  assert.equal(read('sw.js'), stamped());
});

test('no code mentions claude, and no code or style points at another site or the server root', () => {
  for (const file of readdirSync(site, { recursive: true }).filter((f) => /\.(html|css|js|webmanifest|svg)$/.test(f))) {
    const text = read(file).replaceAll('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(text, /claude/i, file);
    assert.doesNotMatch(text, /https?:\/\//, file);
    assert.doesNotMatch(text, /(?:src|href)="\/|url\(["']?\/|from '\//, file);
  }
});

test('manifest has the needed fields and relative paths', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  for (const key of ['name', 'short_name', 'description', 'theme_color', 'background_color']) assert.ok(m[key]);
  for (const path of [m.start_url, m.scope, ...m.icons.map((i) => i.src)]) assert.doesNotMatch(path, /^\/|:/);
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
});
