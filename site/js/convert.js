// Photo -> averaged cells -> nearest threads -> reduced palette -> smoothed grid.
// No page access here, so this runs in a worker and in tests.
import { distance2, fromHex, mix, toLab } from './color.js';
import { stitchesPerSkein } from './estimate.js';
import { STYLES } from './styles.js';
import { THREADS } from './threads.js';

export const SYMBOLS = 'X+ATVH/LZNKE=PRUWY#DFGJM*C%S4O&3@7B69Q?$';
const LABS = THREADS.map(([, , color]) => toLab(fromHex(color)));
const ALL = THREADS.map((_, i) => i);

/** Neighbor limit and squared Lab tolerance for Off, Light, Medium and Strong. */
const SMOOTHING = [[0, 0], [1, 500], [2, 800], [3, 1200]];
const MIN_SIDE = 8;

/** The biggest frame of the chosen shape, shrunk by zoom and slid by the two positions (0 to 100). */
export const cropFrame = (photo, { shape, zoom, panX, panY }) => {
  const { width: w, height: h } = photo;
  const ratio = { full: w / h, square: 1, tall: 0.5 }[shape];
  const fw = Math.min(w, h * ratio) / w / zoom;
  const fh = Math.min(h, w / ratio) / h / zoom;
  return [((1 - fw) * panX) / 100, ((1 - fh) * panY) / 100, fw, fh];
};

/** Stitches wide and tall: the biggest grid that fits a [short, long] size in inches, turned to suit the picture. */
export const gridSize = (w, h, [shortInches, longInches], count) => {
  const inches = Math.min(longInches, (shortInches * Math.max(w, h)) / Math.min(w, h));
  const long = Math.floor(inches * count + 1e-6);
  return w >= h
    ? [long, Math.max(MIN_SIDE, Math.round((long * h) / w))]
    : [Math.max(MIN_SIDE, Math.round((long * w) / h)), long];
};

const averageCells = (photo, [fx, fy, fw, fh], W, H) => {
  const { width, height, data } = photo;
  const cw = fw * width;
  const ch = fh * height;
  const edges = (start, length, n, max) =>
    Array.from({ length: n }, (_, i) => {
      const from = Math.min(max - 1, Math.floor(start + (i * length) / n));
      return [from, Math.min(max, Math.max(from + 1, Math.floor(start + ((i + 1) * length) / n)))];
    });
  const cols = edges(fx * width, cw, W, width);
  const rows = edges(fy * height, ch, H, height);
  const cells = [];
  for (const [y0, y1] of rows) {
    for (const [x0, x1] of cols) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = y0; j < y1; j++) {
        for (let o = (j * width + x0) * 4, end = (j * width + x1) * 4; o < end; o += 4) {
          r += data[o];
          g += data[o + 1];
          b += data[o + 2];
        }
      }
      const n = (x1 - x0) * (y1 - y0);
      cells.push([r / n, g / n, b / n]);
    }
  }
  return cells;
};

/** Reads averaged cells at any position, blending between cells and holding at the edges. */
const sampler = (cells, W, H) => (x, y) => {
  x = Math.max(0, Math.min(W - 1, x));
  y = Math.max(0, Math.min(H - 1, y));
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  if (!u && !v) return cells[j * W + i];
  const i2 = Math.min(W - 1, i + 1);
  const j2 = Math.min(H - 1, j + 1);
  return mix(mix(cells[j * W + i], cells[j * W + i2], u), mix(cells[j2 * W + i], cells[j2 * W + i2], u), v);
};

const nearest = (lab, options) => {
  let best = options[0];
  let min = Infinity;
  for (const i of options) {
    const d = distance2(lab, LABS[i]);
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return best;
};

/** Merges the cheapest color into its next nearest until `limit` remain. */
const reducePalette = (labs, limit) => {
  const clusters = new Map();
  for (const p of labs) {
    const i = nearest(p, ALL);
    let c = clusters.get(i);
    if (!c) clusters.set(i, (c = { weight: 0, sum: [0, 0, 0] }));
    c.weight++;
    for (let k = 0; k < 3; k++) c.sum[k] += p[k];
  }
  const active = [...clusters.keys()];
  while (active.length > limit) {
    let best = Infinity;
    let drop = 0;
    let into = 0;
    active.forEach((i, n) => {
      const c = clusters.get(i);
      const mean = c.sum.map((v) => v / c.weight);
      let min = Infinity;
      let target = 0;
      for (const j of active) {
        if (j === i) continue;
        const d = distance2(mean, LABS[j]);
        if (d < min) {
          min = d;
          target = j;
        }
      }
      const cost = c.weight ** 0.8 * min;
      if (cost < best) {
        best = cost;
        drop = n;
        into = target;
      }
    });
    const from = clusters.get(active[drop]);
    const to = clusters.get(into);
    to.weight += from.weight;
    from.sum.forEach((v, k) => (to.sum[k] += v));
    active.splice(drop, 1);
  }
  return active;
};

const neighbors = (grid, W, H, x, y) => {
  const found = [];
  for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) {
    for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) {
      if (i !== x || j !== y) found.push(grid[j * W + i]);
    }
  }
  return found;
};

const smoothGrid = (grid, W, H, level) => {
  const [limit, tolerance] = SMOOTHING[level];
  for (let pass = 0; pass < (limit ? 2 : 0); pass++) {
    const out = grid.slice();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const own = grid[y * W + x];
        const around = neighbors(grid, W, H, x, y);
        let same = 0;
        for (const v of around) if (v === own) same++;
        if (same >= limit) continue;
        const tally = {};
        let most = 0;
        for (const v of around) {
          tally[v] = (tally[v] || 0) + 1;
          if (v !== own && tally[v] > most && distance2(LABS[v], LABS[own]) < tolerance) {
            most = tally[v];
            out[y * W + x] = v;
          }
        }
      }
    }
    grid = out;
  }
  return grid;
};

/**
 * @param photo {width, height, data} with RGBA bytes
 * @param settings {shape, zoom, panX, panY, style, size ([short, long] in inches), count (stitches per inch), colors, smoothing (0-3)}
 * @returns {width, height, count, grid, palette, lone}; grid holds indexes into THREADS, row by row
 */
export const convert = (photo, settings) => {
  const frame = cropFrame(photo, settings);
  const { size, count, colors, smoothing, style } = settings;
  const [W, H] = gridSize(frame[2] * photo.width, frame[3] * photo.height, size, count);
  const cells = averageCells(photo, frame, W, H);
  const paint = STYLES[style]?.(sampler(cells, W, H), W, H);
  const labs = cells.map((cell, i) => {
    if (paint) return toLab(paint(i % W, Math.floor(i / W)));
    // averaging dulls a photo, so lift its color a little
    const lab = toLab(cell);
    lab[1] *= 1.45;
    lab[2] *= 1.2;
    return lab;
  });

  const threads = reducePalette(labs, colors);
  const grid = smoothGrid(labs.map((p) => nearest(p, threads)), W, H, smoothing);

  const stitches = {};
  let lone = 0;
  grid.forEach((t, i) => {
    stitches[t] = (stitches[t] || 0) + 1;
    if (!neighbors(grid, W, H, i % W, Math.floor(i / W)).includes(t)) lone++;
  });
  const palette = Object.keys(stitches)
    .sort((a, b) => stitches[b] - stitches[a])
    .map((key, k) => {
      const [id, name, color] = THREADS[key];
      const n = stitches[key];
      return {
        thread: +key,
        id,
        name,
        color,
        lightness: LABS[key][0],
        symbol: SYMBOLS[k],
        stitches: n,
        skeins: Math.ceil(n / stitchesPerSkein(count)),
      };
    });
  return { width: W, height: H, count, grid, palette, lone };
};
