// Printable pages, US Letter in points, origin at the top left. Every page is drawn through a
// surface with rect, line, text and image, so screen pages and PDF pages always match.
import { estimate, stitchesPerSkein } from './estimate.js';
import { dollars, finishedSize, number, plural, strandText } from './format.js';

export const PAGE = { width: 612, height: 792, margin: 36 };
const RED = '#a93a2a';
const BLUE = '#1f5fd0';
const MAX_COLUMNS = 40;
const MAX_ROWS = 50;
const OVERLAP = 3;
const KEY_ROWS = 20;

/** Splits N stitches into runs of at most `max`, breaking on multiples of 10. */
export const splitSections = (n, max) => {
  const step = Math.ceil(n / Math.ceil(n / max) / 10) * 10;
  const runs = [];
  for (let a = 0; a < n; a += step) runs.push([a, Math.min(n, a + step)]);
  return runs;
};

const sectionsOf = (p) => ({ cols: splitSections(p.width, MAX_COLUMNS), rows: splitSections(p.height, MAX_ROWS) });
const ink = (thread) => (thread.lightness > 58 ? '#000000' : '#ffffff');
const footer = (s, text) => s.text(text, PAGE.width / 2, 770, 8, { align: 'center', color: '#555555' });

/** Page 1. `image` is the stitched preview, in whatever form the surface accepts. */
export const drawCover = (pattern, surface, { image, price = 0 }) => {
  const { width: W, height: H, count } = pattern;
  const s = surface;
  const { skeins, yards } = estimate(pattern);
  const cut = (stitches) => Math.ceil(stitches / count + 4);
  const lines = [
    `Finished size ${finishedSize(pattern)} (${W} x ${H} stitches) on ${count} count aida`,
    `Cut white fabric to at least ${cut(W)} x ${cut(H)} in, which leaves 2 in on each side`,
    `${pattern.palette.length} DMC colors, ${strandText(count)}, full cross stitches only, ${number(W * H)} stitches in total`,
    pattern.look,
    `Buy ${plural(skeins, 'skein')} (about ${plural(yards, 'yard')} used)` +
      (price ? `, about ${dollars(skeins * price)} at ${dollars(price)} each, before tax` : ''),
  ].filter(Boolean);
  s.text(`${pattern.name} cross stitch`, PAGE.margin, 60, 24, { bold: true });
  lines.forEach((t, i) => s.text(t, PAGE.margin, 82 + i * 15, 10.5));

  const k = Math.min(540 / W, 560 / H);
  const iw = W * k;
  const ih = H * k;
  const ix = PAGE.width / 2 - iw / 2;
  const iy = 76 + lines.length * 15;
  s.image(image, ix, iy, iw, ih);
  const { cols, rows } = sectionsOf(pattern);
  cols.forEach(([a], i) => i && s.line(ix + a * k, iy, ix + a * k, iy + ih, 2, RED));
  rows.forEach(([a], i) => i && s.line(ix, iy + a * k, ix + iw, iy + a * k, 2, RED));
  // number badges shrink on big patterns and never hang off the picture
  const badge = Math.max(11, Math.min(22, cols[0][1] * k * 0.3, rows[0][1] * k * 0.3));
  const inset = badge * 0.23;
  rows.forEach(([a], j) =>
    cols.forEach(([b], i) => {
      const x = Math.min(ix + b * k + inset, ix + iw - badge);
      const y = Math.min(iy + a * k + inset, iy + ih - badge);
      s.rect(x, y, badge, badge, RED);
      s.text(j * cols.length + i + 1, x + badge / 2, y + badge * 0.71, badge * 0.59, { bold: true, align: 'center', color: '#ffffff' });
    }),
  );
  footer(s, 'Red numbers show which section page covers each area');
  return s;
};

const drawKey = (pattern, s, { blackAndWhite }) => {
  const M = PAGE.margin;
  s.text('Thread key', M, 54, 24, { bold: true });
  s.text(
    `Skeins allow about ${number(stitchesPerSkein(pattern.count))} stitches each with ${strandText(pattern.count)}, including some waste.`,
    M, 72, 9.5,
  );
  s.text('Colors shown here are approximate. Match threads by DMC number.', M, 85, 9.5);
  pattern.palette.forEach((t, i) => {
    const x = M + (i >= KEY_ROWS ? 276 : 0);
    const y = 100 + (i % KEY_ROWS) * 32;
    s.rect(x - 0.5, y - 0.5, 25, 25, '#000000');
    s.rect(x, y, 24, 24, blackAndWhite ? '#ffffff' : t.color);
    s.text(t.symbol, x + 12, y + 17, 14, { bold: true, align: 'center', color: blackAndWhite ? '#000000' : ink(t) });
    s.text(`DMC ${t.id}`, x + 32, y + 10, 10.5, { bold: true });
    s.text(t.name, x + 32, y + 22, 9);
    s.text(`${number(t.stitches)} st`, x + 256, y + 10, 9.5, { align: 'right' });
    s.text(plural(t.skeins, 'skein'), x + 256, y + 22, 9, { align: 'right' });
  });
  footer(s, 'Keep this page beside you while you stitch');
  return s;
};

const drawSection = (pattern, s, { blackAndWhite }, { cols, rows, i, j, size }) => {
  const M = PAGE.margin;
  const { width: W, height: H, grid } = pattern;
  const across = cols.length;
  const id = j * across + i + 1;
  const [x0, x1] = cols[i];
  const [y0, y1] = rows[j];
  const left = Math.max(0, x0 - OVERLAP);
  const right = Math.min(W, x1 + OVERLAP);
  const top = Math.max(0, y0 - OVERLAP);
  const bottom = Math.min(H, y1 + OVERLAP);
  const gx = M + 22;
  const gy = 144;
  const X = (v) => gx + (v - left) * size;
  const Y = (v) => gy + (v - top) * size;

  s.text(`Section ${id} of ${across * rows.length}`, M, 56, 20, { bold: true });
  s.text(`Stitch columns ${x0 + 1} to ${x1}, rows ${y0 + 1} to ${y1}`, M, 73, 10.5);
  const beside = [
    i > 0 && `left: section ${id - 1}`,
    i < across - 1 && `right: section ${id + 1}`,
    j > 0 && `above: section ${id - across}`,
    j < rows.length - 1 && `below: section ${id + across}`,
  ].filter(Boolean);
  if (beside.length) {
    s.rect(M - 0.5, 82.5, 12, 12, '#777777');
    s.rect(M, 83, 11, 11, '#dddddd');
    s.text('Gray squares are NOT part of this section. Use them only to line up with the next page.', M + 18, 92, 9.5, { bold: true });
    s.text(`Gray on the ${beside.join(', ')}`, M + 18, 106, 9.5);
  }

  // small map of all sections
  const mw = Math.min(16, 80 / across);
  const mh = Math.min(16, 88 / rows.length);
  const digits = Math.min(8, (mw - 1.5) * 0.75, (mh - 1.5) * 0.85);
  rows.forEach((_, q) =>
    cols.forEach((_, p) => {
      const here = q === j && p === i;
      const mx = PAGE.width - M - (across - p) * mw;
      const my = 38 + q * mh;
      s.rect(mx, my, mw - 1.5, mh - 1.5, here ? RED : '#d0d0d0');
      s.text(q * across + p + 1, mx + (mw - 1.5) / 2, my + (mh - 1.5) / 2 + digits * 0.36, digits, { bold: true, align: 'center', color: here ? '#ffffff' : '#444444' });
    }),
  );

  const byThread = new Map(pattern.palette.map((t) => [t.thread, t]));
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const t = byThread.get(grid[y * W + x]);
      const active = x >= x0 && x < x1 && y >= y0 && y < y1;
      if (!active) s.rect(X(x), Y(y), size, size, '#dddddd');
      else if (!blackAndWhite) s.rect(X(x), Y(y), size, size, t.color);
      const color = !active ? '#8a8a8a' : blackAndWhite ? '#000000' : ink(t);
      s.text(t.symbol, X(x) + size / 2, Y(y) + size * 0.75, size * 0.7, { align: 'center', bold: active, color });
    }
  }

  const gridLines = (heavy) => {
    const w = heavy ? 1.3 : 0.35;
    const c = heavy ? '#222222' : '#888888';
    for (let x = left; x <= right; x++) {
      if ((x % 10 === 0) !== heavy) continue;
      s.line(X(x), Y(top), X(x), Y(bottom), w, c);
      if (heavy && x) s.text(x, X(x), gy - 5, 7.5, { align: 'center' });
    }
    for (let y = top; y <= bottom; y++) {
      if ((y % 10 === 0) !== heavy) continue;
      s.line(X(left), Y(y), X(right), Y(y), w, c);
      if (heavy && y) s.text(y, gx - 4, Y(y) + 2.5, 7.5, { align: 'right' });
    }
  };
  gridLines(false);
  gridLines(true);

  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);
  if (cx >= left && cx <= right) {
    s.line(X(cx), gy - 13, X(cx), Y(bottom) + 6, 1.4, BLUE);
    s.text('center', X(cx), gy - 15, 7, { align: 'center', color: BLUE, bold: true });
  }
  if (cy >= top && cy <= bottom) {
    s.line(gx - 6, Y(cy), X(right) + 6, Y(cy), 1.4, BLUE);
    s.text('center', gx - 2, Y(cy) - 4.5, 6, { align: 'right', color: BLUE, bold: true });
  }
  for (const [a, b, c, d] of [[x0, y0, x1, y0], [x0, y1, x1, y1], [x0, y0, x0, y1], [x1, y0, x1, y1]]) {
    s.line(X(a), Y(b), X(c), Y(d), 2.8, RED);
  }
  footer(s, 'Stitch only inside the red outline. Heavy lines mark every 10 stitches.');
  return s;
};

/**
 * All pages: cover, thread key, then one page per section. Each is a function that draws onto a
 * surface, so a big pattern never needs every page in memory at once.
 */
export const pageDrawers = (pattern, options) => {
  const { cols, rows } = sectionsOf(pattern);
  // the same square size on every page, set by the largest section with its overlap
  const largest = (runs, n) => Math.max(...runs.map(([a, b]) => Math.min(n, b + OVERLAP) - Math.max(0, a - OVERLAP)));
  const size = Math.min(518 / largest(cols, pattern.width), 596 / largest(rows, pattern.height), 14);
  return [
    (s) => drawCover(pattern, s, options),
    (s) => drawKey(pattern, s, options),
    ...rows.flatMap((_, j) => cols.map((_, i) => (s) => drawSection(pattern, s, options, { cols, rows, i, j, size }))),
  ];
};
