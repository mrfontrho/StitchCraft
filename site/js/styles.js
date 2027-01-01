// The six looks besides Photo. Each takes `at(x, y)`, which reads the averaged photo cells (RGB),
// plus the grid size, and returns a function that gives the new color of one cell.
// They apply general techniques to the user's own picture. Random effects use fixed seeds.
import { clamp, fromHex, luma, mix, saturate } from './color.js';

export const STYLE_LABELS = {
  photo: 'Photo (true to the original)',
  picasso: 'Inspired by Picasso: cubist planes',
  warhol: 'Inspired by Warhol: pop art panels',
  vangogh: 'Inspired by Van Gogh: swirling strokes',
  monet: 'Inspired by Monet: soft dabs of light',
  mondrian: 'Inspired by Mondrian: color blocks',
  hokusai: 'Inspired by Hokusai: woodblock print',
};

const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const STYLES = {
  picasso(at, W, H) {
    const r = seeded(21);
    const lines = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8 + r() * 0.1) * Math.PI;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return { c, s, o: W * (0.25 + r() * 0.5) * c + H * ((((i * 3) % 8) + 0.5) / 8) * s };
    });
    const tints = ['#d99a3c', '#2f6690', '#b4532f', '#efd9a8', '#1f3d5a', '#7f9a8c'].map(fromHex);
    const faces = {};
    const faceAt = (x, y) => {
      const key = lines.map((l) => (x * l.c + y * l.s > l.o ? 1 : 0)).join('');
      if (!faces[key]) {
        const q = seeded(parseInt(key, 2) * 977 + 5);
        const a = q() * 6.28;
        faces[key] = {
          dx: (q() - 0.5) * W * 0.07,
          dy: (q() - 0.5) * H * 0.05,
          z: 0.95 + q() * 0.1,
          gx: Math.cos(a),
          gy: Math.sin(a),
          tint: tints[Math.floor(q() * 6)],
          b: (q() - 0.5) * 16,
        };
      }
      return faces[key];
    };
    return (x, y) => {
      const o = faceAt(x, y);
      const u = x - W / 2;
      const v = y - H / 2;
      const p = at(W / 2 + u * o.z + o.dx, H / 2 + v * o.z + o.dy);
      const l = luma(p);
      // light falls across each plane, strongest at its edges
      let edge = 1e9;
      let n = 0;
      for (const k of lines) {
        const d = x * k.c + y * k.s - k.o;
        if (Math.abs(d) < Math.abs(edge)) {
          edge = d;
          n = k.c * o.gx + k.s * o.gy;
        }
      }
      const g = Math.sign(edge) * (n < 0 ? -1 : 1) * Math.max(0, 1 - Math.abs(edge) / 7) * 30 + o.b;
      const t = Math.round((l + g) / 38) * 38;
      const tinted = o.tint.map((c) => c * (0.25 + t / 165));
      return mix(tinted, [t, t, t], l < 75 || l > 185 ? 0.6 : 0.15).map(clamp);
    };
  },

  warhol(at, W, H) {
    const palettes = [
      ['#1b1b3a', '#e6007e', '#ffd400', '#fff3b0'],
      ['#4a0d67', '#00a6a6', '#ff7a00', '#ffe1f0'],
      ['#7a0019', '#1f5fd0', '#8fd400', '#fff6a0'],
      ['#0b3d2e', '#ff3b30', '#5cc8ff', '#ffe600'],
    ].map((p) => p.map(fromHex));
    const w = Math.floor(W / 2);
    const h = Math.floor(H / 2);
    return (x, y) => {
      const i = x >= w ? 1 : 0;
      const j = y >= h ? 1 : 0;
      const a = ((x - i * w) * W) / (i ? W - w : w);
      const b = ((y - j * h) * H) / (j ? H - h : h);
      let p = [0, 0, 0];
      for (const [q, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const s = at(a + q, b + r);
        p = p.map((v, k) => v + s[k] / 4);
      }
      const l = luma(p);
      return palettes[j * 2 + i][l < 75 ? 0 : l < 135 ? 1 : l < 195 ? 2 : 3];
    };
  },

  vangogh(at, W, H) {
    const noise = Array.from({ length: W * H }, seeded(3));
    const eddies = [[0.22, 0.28, 1], [0.8, 0.2, -1], [0.82, 0.55, 1], [0.15, 0.62, -1]];
    const flow = (x, y) => {
      let a = 1;
      let b = 0.12 * Math.sin((x / W) * 9);
      for (const [p, q, s] of eddies) {
        const u = x - p * W;
        const v = y - q * H;
        const w = 3.2 * Math.exp(-(u * u + v * v) / (W * W * 0.045)) * s;
        const d = Math.hypot(u, v) + 0.5;
        a -= (v / d) * w;
        b += (u / d) * w;
      }
      const m = Math.hypot(a, b) || 1;
      return [a / m, b / m];
    };
    return (x, y) => {
      let t = 0;
      let k = 0;
      for (const s of [1, -1]) {
        let a = x;
        let b = y;
        for (let i = 0; i < 7; i++) {
          const [c, d] = flow(a, b);
          a += c * s;
          b += d * s;
          const X = Math.round(a);
          const Y = Math.round(b);
          if (X >= 0 && Y >= 0 && X < W && Y < H) {
            t += noise[Y * W + X];
            k++;
          }
        }
      }
      const q = ((k ? t / k : 0.5) - 0.5) * 2.2;
      const [c, d] = flow(x, y);
      const p = saturate(at(x + c * q * 3, y + d * q * 3), 1.55);
      const l = luma(p);
      const light = l > 165;
      return mix(p, light ? [250, 208, 96] : [24, 52, 128], light ? 0.2 + Math.max(0, q) * 0.7 : 0.25).map((v) =>
        clamp(v + q * 75),
      );
    };
  },

  monet(at, W, H) {
    const r = seeded(11);
    const jitter = Array.from({ length: W * H }, () => [r() - 0.5, r() - 0.5, r() - 0.5]);
    return (x, y) => {
      const row = Math.floor(y / 2);
      const d = jitter[row * W + Math.floor((x + (row % 2) * 2) / 4)] || [0, 0, 0];
      const p = saturate(at(x + d[0] * 5, y + d[1] * 3), 1.25);
      const dark = luma(p) < 110;
      return mix(p, dark ? [104, 98, 160] : [250, 226, 214], dark ? 0.42 : 0.25).map((v, k) =>
        clamp(v + d[2] * [34, 16, -26][k] + 8),
      );
    };
  },

  mondrian(at, W, H) {
    const out = Array(W * H);
    const [white, , gray, black, blue, red, yellow] = [
      '#f7f4ea', '#f7f4ea', '#d9d9d4', '#16161a', '#1d4fa8', '#c8201c', '#f2c311',
    ].map(fromHex);
    const light = new Float64Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) light[y * W + x] = luma(at(x, y));

    // split a block along its strongest edge until it is calm or small, then fill it flat
    const block = (x, y, w, h, depth) => {
      const n = w * h;
      let m = [0, 0, 0];
      for (let b = y; b < y + h; b++) {
        for (let a = x; a < x + w; a++) {
          const p = at(a, b);
          m = m.map((q, k) => q + p[k] / n);
        }
      }
      const l = luma(m);
      let v = 0;
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) v += Math.abs(light[b * W + a] - l) / n;

      if (depth < 12 && Math.max(w, h) > 8 && (v > 17 || Math.max(w, h) > W * 0.6)) {
        let q = 0;
        if (w >= h * 0.8) {
          let c = x + Math.round(w / 2);
          for (let a = x + 3; a < x + w - 3; a++) {
            let e = 0;
            for (let b = y; b < y + h; b++) e += Math.abs(light[b * W + a] - light[b * W + a - 1]);
            if (e > q) {
              q = e;
              c = a;
            }
          }
          block(x, y, c - x, h, depth + 1);
          block(c, y, x + w - c, h, depth + 1);
        } else {
          let c = y + Math.round(h / 2);
          for (let b = y + 3; b < y + h - 3; b++) {
            let e = 0;
            for (let a = x; a < x + w; a++) e += Math.abs(light[b * W + a] - light[(b - 1) * W + a]);
            if (e > q) {
              q = e;
              c = b;
            }
          }
          block(x, y, w, c - y, depth + 1);
          block(x, c, w, y + h - c, depth + 1);
        }
        return;
      }

      const fill =
        l < 70 ? black
        : m[2] - m[0] > 38 ? blue
        : m[0] - m[2] > 26 && m[0] - m[1] > 12 ? red
        : m[1] - m[2] > 11 && l < 150 ? yellow
        : l > 185 ? white
        : gray;
      for (let b = y; b < y + h; b++) {
        for (let a = x; a < x + w; a++) out[b * W + a] = (a === x && x) || (b === y && y) ? black : fill;
      }
    };
    block(0, 0, W, H, 0);
    return (x, y) => out[y * W + x];
  },

  hokusai(at) {
    const tones = ['#14284b', '#2c5580', '#6f9dba', '#b9cfd0', '#efe6cf'].map(fromHex);
    return (x, y) => {
      const p = at(x, y);
      const l = luma(p);
      const edge = Math.abs(l - luma(at(x + 1, y))) + Math.abs(l - luma(at(x, y + 1)));
      if (edge > 95) return [18, 32, 58];
      if (p[0] - p[2] > 28 && p[0] - p[1] > 18) return l > 95 ? [196, 116, 84] : [150, 74, 58];
      if (p[1] - p[2] > 12 && l < 150) return l > 85 ? [132, 142, 92] : [72, 92, 66];
      return tones[l < 60 ? 0 : l < 112 ? 1 : l < 158 ? 2 : l < 200 ? 3 : 4];
    };
  },
};
