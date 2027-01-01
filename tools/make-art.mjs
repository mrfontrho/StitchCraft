// Draws the project's original artwork: sample picture, icons, stitched wordmark and trims.
// Run `node tools/make-art.mjs` after changing it, then `npm run stamp`.
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const site = new URL('../site/', import.meta.url);
mkdirSync(new URL('img/', site), { recursive: true });
const save = (path, data) => writeFileSync(new URL(path, site), data);

/** One cross stitch: two crossed threads, the top one with a thin shadow. */
const cross = (x, y, z, color, shade = 'rgba(10,20,45,.28)', weight = 0.3) => {
  const a = z * 0.2;
  const b = z * 0.8;
  const line = (x1, y1, x2, y2, c, w) =>
    `<path d="M${x + x1} ${y + y1}L${x + x2} ${y + y2}" stroke="${c}" stroke-width="${w}"/>`;
  return line(a, a, b, b, color, z * weight) + line(a, b, b, a, shade, z * (weight + 0.12)) + line(a, b, b, a, color, z * weight);
};
const svg = (w, h, body, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" stroke-linecap="round" fill="none"${extra}>${body}</svg>`;
const chart = (rows, z, colors, ox = 0, oy = 0, weight) =>
  rows.flatMap((row, y) => [...row].map((c, x) => (colors[c] ? cross(ox + x * z, oy + y * z, z, colors[c], undefined, weight) : ''))).join('');

// wordmark
const LETTERS = {
  S: ['.###.', '#...#', '#....', '.###.', '....#', '#...#', '.###.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  i: ['#', '.', '#', '#', '#', '#', '#'],
  h: ['#....', '#....', '#.##.', '##..#', '#...#', '#...#', '#...#'],
  c: ['.....', '.....', '.###.', '#...#', '#....', '#...#', '.###.'],
  a: ['.....', '.....', '.###.', '....#', '.####', '#...#', '.####'],
  f: ['..##', '.#..', '####', '.#..', '.#..', '.#..', '.#..'],
  t: ['.#..', '.#..', '####', '.#..', '.#..', '.#..', '..##'],
};
const word = Array.from({ length: 7 }, (_, y) => [...'StitchCraft'].map((l) => LETTERS[l][y]).join('.'));
save('img/wordmark.svg', svg(word[0].length * 8, 56, chart(word, 8, { '#': '#ffffff' }, 0, 0, 0.38)));

// sampler border, one repeat
const border = [
  '........r.......',
  '.b.....r.r.....b',
  'b.b...r.g.r...b.',
  '...b.r.ggg.r.b..',
  'b.b...r.g.r...b.',
  '.b.....r.r.....b',
  '........r.......',
];
save('img/border.svg', svg(16 * 6, 42, chart(border, 6, { r: '#ffb199', b: '#bcd3f5', g: '#f2c75c' })));

// running stitch
save('img/running-stitch.svg', svg(18, 4, '<path d="M3 2H12" stroke="#a93a2a" stroke-width="2.6"/>'));

// a loose end of floss and the needle it is threaded on
const tail = 'M2 38C60 60 96 8 150 20S214 60 176 52 196 4 262 22 330 44 372 29';
save(
  'img/needle.svg',
  svg(
    470, 64,
    `<path d="${tail}" stroke="#ffb199" stroke-width="3.4"/><path d="${tail}" stroke="#a93a2a" stroke-opacity=".5" stroke-width="3.4" stroke-dasharray="1.5 4.5" stroke-linecap="butt"/>` +
      '<path d="M362 30.5C364 25 378 25 388 27L466 36 388 34C376 34 364 35 362 30.5Z" fill="#eef3fb"/><path d="M368 30L379 31" stroke="#1f4785" stroke-width="2.6"/>',
  ),
);

// arrow for menus
save('img/arrow.svg', svg(12, 8, '<path d="M1.5 1.5L6 6 10.5 1.5" stroke="#16233d" stroke-width="2.2"/>'));

// icon: a stitched heart on blue aida
const heart = [
  '..rr...rr..',
  '.rppr.rrrr.',
  'rpprrrrrrrr',
  'rprrrrrrrrd',
  'rrrrrrrrrrd',
  '.rrrrrrrrd.',
  '..rrrrrrd..',
  '...rrrrd...',
  '....rrd....',
  '.....d.....',
];
const icon = (padding, radius) => {
  const z = (512 - padding * 2) / 11;
  const top = (512 - z * 10) / 2;
  let holes = '';
  for (let y = (top % z) - z; y <= 512; y += z) {
    for (let x = (padding % z) - z; x <= 512; x += z) holes += `<circle cx="${x}" cy="${y}" r="${z * 0.09}" fill="#173a70"/>`;
  }
  return svg(
    512, 512,
    `<clipPath id="c"><rect width="512" height="512" rx="${radius}"/></clipPath><g clip-path="url(#c)"><rect width="512" height="512" fill="#2b5ca6"/>${holes}` +
      chart(heart, z, { r: '#fff6ee', p: '#ffffff', d: '#ffc9b8' }, padding, top) + '</g>',
  );
};
save('icons/icon.svg', icon(64, 96));

const browser = await chromium.launch();
const raster = async (source, w, h, path) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const url = `data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}`;
  await page.setContent(`<body style="margin:0"><img src="${url}" style="display:block;width:${w}px;height:${h}px">`);
  await page.locator('img').evaluate((i) => i.decode());
  save(path, await page.screenshot({ omitBackground: true }));
  await page.close();
};
await raster(icon(64, 96), 192, 192, 'icons/icon-192.png');
await raster(icon(64, 96), 512, 512, 'icons/icon-512.png');
await raster(icon(112, 0), 512, 512, 'icons/icon-maskable-512.png');
await raster(icon(80, 0), 180, 180, 'icons/apple-touch-icon.png');
await raster(readFileSync(new URL('art/sample.svg', import.meta.url), 'utf8'), 675, 900, 'sample/sample.png');
await browser.close();
