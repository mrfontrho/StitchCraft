// Runs the original converter from reference/reference-app.html beside the port.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { convert, cropFrame, SYMBOLS } from '../../site/js/convert.js';
import { splitSections } from '../../site/js/layout.js';
import { THREADS } from '../../site/js/threads.js';
import { defaults, testPhoto } from './pictures.js';

const html = readFileSync(new URL('../../reference/reference-app.html', import.meta.url), 'utf8');
const source = html.slice(html.indexOf('const DMC='), html.indexOf('// whole skeins to buy'));
const splitter = html.slice(html.indexOf('const split='), html.indexOf('const ink='));
const reference = new Function(`${source}${splitter}; return { DMC, SYM, split, run: (photo, box, ...a) => { src = photo; return convert(frame(box), ...a); } };`)();
const shapes = { full: 'full', square: 'sq', tall: 'tower' };

const compare = (photo, settings) => {
  const s = { ...defaults, ...settings };
  const old = reference.run(
    photo, { crop: shapes[s.shape], zoom: s.zoom, px: s.panX, py: s.panY }, s.size[1], s.colors, s.smoothing, s.style, s.count,
  );
  const now = convert(photo, s);
  assert.deepEqual([now.width, now.height, now.lone], [old.W, old.H, old.single]);
  assert.deepEqual(now.grid, old.g);
  assert.deepEqual(
    now.palette.map((t) => [t.id, t.name, t.color, t.symbol, t.stitches, t.skeins]),
    old.pal.map((t) => [t.d, t.name, t.h, t.s, t.n, t.sk]),
  );
};

test('thread table and symbols match the reference', () => {
  assert.deepEqual(THREADS, reference.DMC.map((t) => [t.d, t.n, t.h]));
  assert.equal(SYMBOLS, reference.SYM);
});

test('patterns match the reference, stitch for stitch', () => {
  const portrait = testPhoto();
  const landscape = testPhoto(900, 610);
  compare(portrait, {});
  compare(landscape, { shape: 'tall', zoom: 1.7, panX: 20, panY: 80, colors: 12 });
  for (let smoothing = 0; smoothing < 4; smoothing++) compare(landscape, { smoothing, count: 11, colors: 30, shape: 'square' });
  compare(portrait, { count: 22, colors: 40 });
  compare(testPhoto(40, 25), { zoom: 4, panX: 100, panY: 100 });
  for (const style of ['picasso', 'warhol', 'vangogh', 'monet', 'mondrian', 'hokusai']) {
    compare(portrait, { style });
    compare(landscape, { style, count: 6, size: [3, 3], colors: 6, shape: 'tall' });
  }
});

test('section splits match the reference for every possible size', () => {
  for (let n = 8; n <= 154; n++) for (const max of [40, 50]) assert.deepEqual(splitSections(n, max), reference.split(n, max));
});

test('crop frame stays inside the picture', () => {
  const photo = { width: 900, height: 610 };
  for (const shape of Object.keys(shapes)) {
    const [x, y, w, h] = cropFrame(photo, { shape, zoom: 2.5, panX: 100, panY: 100 });
    assert.ok(x >= 0 && y >= 0 && x + w <= 1 + 1e-9 && y + h <= 1 + 1e-9);
  }
});
