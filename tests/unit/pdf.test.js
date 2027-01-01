import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { convert } from '../../site/js/convert.js';
import { PAGE, pagesOf } from '../../site/js/layout.js';
import { textWidth, writePdf } from '../../site/js/surfaces.js';
import { defaults, testPhoto } from './pictures.js';

// one gray dot, standing in for the stitched cover picture
const jpeg = {
  width: 1,
  height: 1,
  bytes: new Uint8Array(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64')),
};
const built = (settings = {}, photo = testPhoto()) => {
  const s = { ...defaults, ...settings };
  return { ...convert(photo, s), name: 'Photo', look: s.tint ? 'Colors moved toward sky blue, 100%' : '' };
};
const drawPages = (pattern, make, options) => pagesOf(pattern, options).map((page) => page.draw(make(page)));
const open = async (pattern, options = {}) => {
  const bytes = Buffer.concat(await writePdf(pagesOf(pattern, options), jpeg));
  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const { items } = await (await pdf.getPage(i)).getTextContent();
    pages.push(items.map((t) => t.str).filter((t) => t.trim()));
  }
  return pages;
};

test('the PDF opens, has one page per section plus three, and its text can be read', async () => {
  const pattern = built({ hue: 240, tint: 100 });
  const pages = await open(pattern, { price: 0.99 });
  assert.equal(pages.length, 7);
  const text = pages.map((p) => p.join('\n'));
  assert.match(text[0], /Photo cross stitch/);
  assert.match(text[0], /Finished size 5.29 x 7 in \(74 x 98 stitches\) on 14 count aida/);
  assert.match(text[0], /at least 10 x 11 in/);
  assert.match(text[0], /Colors moved toward sky blue, 100%/);
  assert.match(text[0], /at \$0\.99 each, before tax/);
  assert.match(text[2], /approximate\. Match threads by DMC number/);
  for (const t of pattern.palette) assert.ok(pages[2].includes(`DMC ${t.id}`) && pages[2].includes(t.name));
  assert.ok(pages[2].includes(`${pattern.palette[0].stitches.toLocaleString('en-US')} stitches`));
  assert.match(text[5], /Section 3 of 4/);
  assert.match(text[5], /Stitch columns 1 to 40, rows 51 to 98/);
  assert.match(text[5], /Gray squares are NOT part of this section\. Use them only to line up with the next page\./);
  assert.match(text[5], /Gray on the right: section 4, above: section 1/);
});

test('page counts from smallest to largest', async () => {
  assert.equal((await open(built({ count: 22, colors: 40 }), { blackAndWhite: true })).length, 15);
  assert.equal((await open(built({ count: 22, size: [16, 20] }, testPhoto(720, 900)))).length, 84);
  const small = await open(built({ count: 6, size: [3, 3] }));
  assert.equal(small.length, 4);
  assert.doesNotMatch(small[3].join(), /Gray/);
});

/** Records what is drawn, to check positions and colors. */
const recorder = ({ width, height } = PAGE) => {
  const calls = { width, height, symbols: 0, rect: [], line: [], text: [] };
  return {
    calls,
    image() {},
    symbols: (symbol, n) => (calls.symbols += n),
    rect: (x, y, w, h, color) => calls.rect.push({ x, y, w, h, color }),
    line: (x1, y1, x2, y2, w, color) => calls.line.push({ x1, y1, x2, y2, w, color }),
    text: (text, x, y, size, o = {}) => {
      const w = textWidth(text, size, o.bold);
      const left = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
      calls.text.push({ text: String(text), left, right: left + w, y, size, ...o });
    },
  };
};

test('nothing runs into the page margins', () => {
  const photos = [testPhoto(), testPhoto(900, 620), testPhoto(900, 900)];
  for (const photo of photos) {
    for (const craft of ['cross', 'needlepoint']) for (const [count, size] of [[craft === 'cross' ? 6 : 10, [7, 7]], [14, [7, 7]], [18, [7, 7]], [craft === 'cross' ? 22 : 24, [16, 20]]]) {
      const pattern = built({ craft, count, size, colors: 40, hue: 240, tint: 100 }, photo);
      for (const { calls } of drawPages(pattern, recorder, { price: 999.99, canvasPrice: 999.99 })) {
        for (const t of calls.text) {
          assert.ok(t.left >= PAGE.margin - 0.5 && t.right <= calls.width - PAGE.margin + 0.5, `"${t.text}" ${t.left} to ${t.right}`);
        }
        for (const r of calls.rect) assert.ok(r.x >= 35 && r.x + r.w <= calls.width - 35 && r.y + r.h < calls.height - 30);
      }
    }
  }
});

test('gray overlap: 3 stitches from each neighbor, never in color, outlined in red', () => {
  for (const blackAndWhite of [false, true]) {
    const pattern = built();
    const colors = new Set(pattern.palette.map((t) => t.color));
    const pages = drawPages(pattern, recorder, { blackAndWhite }).slice(3);
    const sizes = new Set();
    pages.forEach(({ calls }) => {
      const gray = calls.rect.filter((r) => r.color === '#dddddd' && r.y >= 143);
      const colored = calls.rect.filter((r) => colors.has(r.color));
      const grayText = calls.text.filter((t) => t.color === '#8a8a8a');
      assert.equal(grayText.length, gray.length);
      assert.equal(colored.length > 0, !blackAndWhite);
      gray.forEach((r) => sizes.add(r.w.toFixed(4)));
      const red = calls.line.filter((l) => l.color === '#a93a2a');
      assert.equal(red.length, 4);
      const [x0, x1] = [Math.min(...red.map((l) => l.x1)), Math.max(...red.map((l) => l.x2))];
      const [y0, y1] = [Math.min(...red.map((l) => l.y1)), Math.max(...red.map((l) => l.y2))];
      const inside = (r) => r.x + r.w / 2 > x0 && r.x + r.w / 2 < x1 && r.y + r.h / 2 > y0 && r.y + r.h / 2 < y1;
      assert.ok(gray.every((r) => !inside(r)) && colored.every(inside));
    });
    assert.equal(sizes.size, 1);
    // section 1 is 40 x 50 with neighbors right and below
    assert.equal(pages[0].calls.rect.filter((r) => r.color === '#dddddd' && r.y >= 143).length, 43 * 53 - 40 * 50);
  }
});

test('cover badges stay on the picture', () => {
  for (const [count, size] of [[6, [4, 4]], [14, [5, 7]], [22, [16, 20]], [20, [4, 6]]]) {
    let picture;
    const s = { ...recorder(), image: (_, x, y, w, h) => (picture = { x, y, w, h }) };
    pagesOf(built({ count, size }), {})[0].draw(s);
    for (const r of s.calls.rect) {
      assert.ok(r.x >= picture.x && r.y >= picture.y && r.x + r.w <= picture.x + picture.w + 0.01 && r.y + r.h <= picture.y + picture.h + 0.01);
    }
  }
});

test('the full chart holds every stitch, numbered to the last ten, on one page that suits the pattern', async () => {
  for (const [count, size] of [[6, [4, 4]], [14, [5, 7]], [22, [16, 20]]]) {
    const pattern = built({ count, size });
    const page = pagesOf(pattern, {})[1];
    const { calls } = page.draw(recorder(page));
    assert.equal(calls.symbols, pattern.grid.length);
    const area = calls.rect.reduce((sum, r) => sum + r.w * r.h, 0);
    assert.ok(Math.abs(area - pattern.grid.length * 144) < 1);
    const last = String(Math.floor(pattern.height / 10) * 10);
    assert.ok(calls.text.filter((t) => t.text === last).length >= 2);
    assert.ok(page.width < 14400 && page.height < 14400, 'PDF page size limit');
  }
  const pattern = built({ count: 6 });
  const pages = await open(pattern, { blackAndWhite: true });
  const rows = pages[1].join('').replace(/\s/g, '');
  const top = pattern.palette[0];
  assert.match(rows, /Fullchartforscreens/);
  assert.ok(rows.split(top.symbol).length - 1 >= top.stitches);
});

test('a needlepoint PDF talks about canvas and tent stitch', async () => {
  const pages = await open(built({ craft: 'needlepoint', count: 18, size: [5, 7] }), { price: 0.9, canvasPrice: 60 });
  const cover = pages[0].join('\n');
  assert.match(cover, /Photo needlepoint/);
  assert.match(cover, /on 18 mesh canvas/);
  assert.match(cover, /Cut needlepoint canvas to at least 9 x 11 in/);
  assert.match(cover, /4 strands, tent stitch only/);
  assert.match(cover, /basketweave or continental/);
  assert.match(cover, /Canvas about \$4\.13 at \$60\.00 a yard\. Thread and canvas together about \$\d+\.\d\d/);
  assert.match(pages[2].join('\n'), /about 1,950 stitches each with 4 strands/);
  assert.doesNotMatch(pages.flat().join(), /cross stitch|aida/i);
});
