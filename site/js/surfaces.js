// Two drawing surfaces with the same calls: canvas for the screen and a small PDF writer for print.

/** Paints one stitch of each thread, stacked in a column. Returns its pixels, one number per pixel. */
const stitchTiles = (palette, z, craft) => {
  const canvas = document.createElement('canvas');
  canvas.width = z;
  canvas.height = z * palette.length;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.lineCap = 'round';
  const e = z * 0.18;
  palette.forEach((t, n) => {
    c.save();
    c.beginPath();
    c.rect(0, n * z, z, z);
    c.clip();
    c.fillStyle = '#fff';
    c.fill();
    c.fillStyle = t.color;
    c.globalAlpha = 0.8;
    c.fill();
    c.globalAlpha = 1;
    const stroke = (up, color, width) => {
      c.strokeStyle = color;
      c.lineWidth = z * width;
      c.beginPath();
      // include the eight stitches around it, whose round ends reach into this square
      for (let y = n * z - z; y <= n * z + z; y += z) {
        for (let x = -z; x <= z; x += z) {
          c.moveTo(x + e, y + (up ? z - e : e));
          c.lineTo(x + z - e, y + (up ? e : z - e));
        }
      }
      c.stroke();
    };
    if (craft === 'needlepoint') {
      // one plump slanted stitch, with shade where it dips into the canvas
      c.fillStyle = 'rgba(0,0,0,.3)';
      c.fillRect(0, n * z, z, z);
      stroke(true, t.color, 0.6);
      stroke(true, 'rgba(255,255,255,.14)', 0.2);
    } else {
      stroke(false, t.color, 0.36);
      stroke(true, 'rgba(0,0,0,.16)', 0.48);
      stroke(true, t.color, 0.34);
    }
    c.restore();
  });
  return new Uint32Array(c.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
};

/** Draws the finished pattern as crossed or slanted stitches, `z` canvas pixels per stitch. */
export const drawStitches = ({ craft, width: W, height: H, grid, palette }, canvas, z) => {
  const tiles = stitchTiles(palette, z, craft);
  const tileOf = new Map(palette.map((t, n) => [t.thread, n * z * z]));
  const image = new ImageData(W * z, H * z);
  const out = new Uint32Array(image.data.buffer);
  // copying tiles is many times faster than stroking every stitch, which keeps dragging smooth
  grid.forEach((t, i) => {
    const from = tileOf.get(t);
    let to = Math.floor(i / W) * z * W * z + (i % W) * z;
    for (let row = 0; row < z; row++, to += W * z) {
      for (let x = 0; x < z; x++) out[to + x] = tiles[from + row * z + x];
    }
  });
  canvas.width = W * z;
  canvas.height = H * z;
  canvas.getContext('2d').putImageData(image, 0, 0);
};

/** One page on a canvas, at twice its point size, or less for pages too big for a phone's canvas. */
export const screenSurface = ({ width, height }) => {
  const canvas = document.createElement('canvas');
  const k = Math.min(2, Math.sqrt(6e6 / (width * height)));
  canvas.width = Math.floor(width * k);
  canvas.height = Math.floor(height * k);
  const c = canvas.getContext('2d');
  c.scale(k, k);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, width, height);
  return {
    canvas,
    rect(x, y, w, h, color) {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    },
    line(x1, y1, x2, y2, width, color) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    },
    text(text, x, y, size, { bold, align = 'left', color = '#000000' } = {}) {
      c.font = `${bold ? 700 : 400} ${size}px Helvetica, Arial, sans-serif`;
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(text, x, y);
    },
    symbols(symbol, n, x, y, size, pitch, color) {
      if (size * k < 5) return; // too small to read on this canvas, and slow to draw
      c.font = `700 ${size}px Helvetica, Arial, sans-serif`;
      c.fillStyle = color;
      c.textAlign = 'center';
      for (let i = 0; i < n; i++) c.fillText(symbol, x + i * pitch, y);
    },
    image(source, x, y, w, h) {
      c.drawImage(source, x, y, w, h);
    },
  };
};

// Helvetica letter widths for characters 32 to 126, in thousandths of the font size. Using the
// real numbers keeps PDF text centered on phones that have no Helvetica to measure with.
const WIDTHS = [
  `278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556
   1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556
   333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584`,
  `278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611
   975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556
   333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584`,
].map((list) => list.trim().split(/\s+/).map(Number));

export const textWidth = (text, size, bold) =>
  ([...String(text)].reduce((sum, ch) => sum + (WIDTHS[bold ? 1 : 0][ch.charCodeAt(0) - 32] ?? 556), 0) * size) / 1000;

const escaped = (t) => t.replace(/[\\()]/g, '\\$&');
const n2 = (v) => +v.toFixed(2);
const pdfColor = (h) => [1, 3, 5].map((i) => n2(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');

/** One page as PDF drawing commands. PDF measures up from the bottom, so y is flipped. */
export const pdfSurface = ({ height }) => {
  const ops = [];
  const up = (y) => n2(height - y);
  return {
    ops,
    rect(x, y, w, h, color) {
      ops.push(`${pdfColor(color)} rg ${n2(x)} ${up(y + h)} ${n2(w)} ${n2(h)} re f`);
    },
    line(x1, y1, x2, y2, width, color) {
      ops.push(`${pdfColor(color)} RG ${width} w ${n2(x1)} ${up(y1)} m ${n2(x2)} ${up(y2)} l S`);
    },
    text(text, x, y, size, { bold, align, color = '#000000' } = {}) {
      const t = String(text).replace(/[^\x20-\x7e]/g, '?');
      if (align) x -= textWidth(t, size, bold) / (align === 'center' ? 2 : 1);
      ops.push(`BT ${pdfColor(color)} rg /F${bold ? 2 : 1} ${n2(size)} Tf ${n2(x)} ${up(y)} Td (${escaped(t)}) Tj ET`);
    },
    /** The same symbol n times in a row, centered on x, x + pitch and so on. */
    symbols(symbol, n, x, y, size, pitch, color) {
      const w = textWidth(symbol, size, true);
      const gap = n > 1 ? [`${n2(pitch - w)} Tc `, ' 0 Tc'] : ['', ''];
      ops.push(`BT ${pdfColor(color)} rg /F2 ${n2(size)} Tf ${gap[0]}${n2(x - w / 2)} ${up(y)} Td (${escaped(symbol).repeat(n)}) Tj${gap[1]} ET`);
    },
    image(_, x, y, w, h) {
      ops.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${up(y + h)} cm /I Do Q`);
    },
  };
};

const squeeze = async (bytes) => {
  const packed = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(packed).arrayBuffer());
};

/**
 * Draws pages one at a time and joins them with one JPEG, {bytes, width, height}, into a PDF file.
 * Returns its byte chunks. Page drawing is compressed where the browser can, which makes files far smaller.
 */
export const writePdf = async (pages, jpeg, onPage) => {
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const put = (chunk) => {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id, ...body) => {
    offsets[id] = length;
    put(`${id} 0 obj\n`);
    body.forEach(put);
    put('\nendobj\n');
  };

  put('%PDF-1.4\n');
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  object(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}]>>`);
  ['Helvetica', 'Helvetica-Bold'].forEach((font, i) =>
    object(3 + i, `<</Type/Font/Subtype/Type1/BaseFont/${font}/Encoding/WinAnsiEncoding>>`),
  );
  object(
    5,
    `<</Type/XObject/Subtype/Image/Width ${jpeg.width}/Height ${jpeg.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.bytes.length}>>\nstream\n`,
    jpeg.bytes,
    '\nendstream',
  );
  const filter = globalThis.CompressionStream ? '/Filter/FlateDecode' : '';
  for (const [i, page] of pages.entries()) {
    onPage?.(i + 1);
    // let the page show progress and stay responsive
    await new Promise((resolve) => setTimeout(resolve));
    const plain = encoder.encode(page.draw(pdfSurface(page)).ops.join('\n'));
    const ops = filter ? await squeeze(plain) : plain;
    object(
      6 + i * 2,
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${n2(page.width)} ${n2(page.height)}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<</I 5 0 R>>>>/Contents ${7 + i * 2} 0 R>>`,
    );
    object(7 + i * 2, `<</Length ${ops.length}${filter}>>\nstream\n`, ops, '\nendstream');
  }
  const xref = length;
  const entries = offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`);
  put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${entries.join('')}`);
  put(`trailer\n<</Size ${offsets.length}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return parts;
};
