// Color math shared by matching, styles and page drawing. Colors are [r, g, b] from 0 to 255.
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const curve = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** sRGB to CIELAB (D65). */
export const toLab = ([r, g, b]) => {
  r = linear(r);
  g = linear(g);
  b = linear(b);
  const x = curve((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = curve(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = curve((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

/** Squared distance between two Lab colors. */
export const distance2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export const fromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const clamp = (v) => Math.max(0, Math.min(255, v));
export const luma = (p) => p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11;
export const saturate = (p, k) => {
  const l = luma(p);
  return p.map((v) => clamp(l + (v - l) * k));
};
