// Controls, state and page wiring.
import { hueName } from './color.js';
import { createConverter } from './converter.js';
import { costs, CRAFTS, cutSize, DEFAULT_SIZE, estimate, parsePrice, TYPICAL_CANVAS_PRICE, TYPICAL_PRICE } from './estimate.js';
import { countText, dollars, finishedSize, inches, number, plural } from './format.js';
import { setUpInstall, setUpOffline } from './install.js';
import { pagesOf } from './layout.js';
import { openPicture } from './picture.js';
import { savePdf } from './save.js';
import { setUpShare } from './share.js';
import { deletePicture, loadPicture, readText, savePicture, writeText } from './store.js';
import { drawStitches, screenSurface } from './surfaces.js';
import { setUpWheel } from './wheel.js';
import { setUpWindow } from './window.js';

const $ = (id) => document.getElementById(id);
const SLIDERS = ['zoom', 'panX', 'panY', 'hue', 'tint', 'count', 'colors', 'smoothing'];
const PHOTO_NOTE = 'Your photo stays on this device.';
const CANNOT_OPEN =
  "This browser can't open that file. Choose a JPEG or PNG, or take a screenshot of the photo and choose that.";

// ---- settings ----

const crafts = [...document.querySelectorAll('[name=craft]')];
const shapes = [...document.querySelectorAll('[name=shape]')];

const chosenCraft = () => crafts.find((r) => r.checked).value;

/** Fits the size menu and count slider to a craft and labels them. */
const fitCraft = (craft, count, size) => {
  const { counts, sizes } = CRAFTS[craft];
  // a size this craft doesn't offer becomes the one closest in area
  const [a, b] = size.split('x').map(Number);
  const gap = (s) => Math.abs(s[0] * s[1] - a * b);
  const pick = sizes.find((s) => s.join('x') === size) ?? sizes.reduce((x, y) => (gap(y) < gap(x) ? y : x));
  $('size').replaceChildren(...sizes.map((s) => new Option(`${s.join(' x ')} in`, s.join('x'))));
  $('size').value = pick.join('x');
  $('size-label').textContent = craft === 'needlepoint' ? 'Finished size' : 'Frame size';
  $('count').max = counts.length - 1;
  $('count').value = counts.indexOf(count);
  $('count-label').textContent = craft === 'needlepoint' ? 'Canvas mesh' : 'Aida count';
  $('fabric').classList.toggle('canvas', craft === 'needlepoint');
};

const readSettings = () => ({
  craft: chosenCraft(),
  shape: shapes.find((r) => r.checked).value,
  size: $('size').value.split('x').map(Number),
  ...Object.fromEntries(SLIDERS.map((id) => [id, +$(id).value])),
  count: CRAFTS[chosenCraft()].counts[$('count').value],
});

const restoreSettings = () => {
  let saved;
  try {
    saved = JSON.parse(readText('settings')) ?? {};
  } catch {
    return;
  }
  const craft = crafts.find((r) => r.value === saved.craft);
  if (craft) craft.checked = true;
  const { counts, sizes, start } = CRAFTS[chosenCraft()];
  const size = sizes.find((s) => s.join() === String(saved.size))?.join('x') ?? DEFAULT_SIZE;
  fitCraft(chosenCraft(), counts.includes(saved.count) ? saved.count : start.count, size);
  for (const id of SLIDERS) {
    // range inputs keep numbers inside their own limits
    if (id !== 'count' && Number.isFinite(saved[id])) $(id).value = saved[id];
  }
  const shape = shapes.find((r) => r.value === saved.shape);
  if (shape) shape.checked = true;
};

const along = (v, start, end, word) => (v === 0 ? start : v === 100 ? end : v === 50 ? 'Centered' : `${v}% ${word}`);
const IN_WORDS = {
  zoom: (s) => (s.zoom === 1 ? 'None' : `${s.zoom.toFixed(2)}x`),
  panX: (s) => along(s.panX, 'Far left', 'Far right', 'across'),
  panY: (s) => along(s.panY, 'Top', 'Bottom', 'down'),
  hue: (s) => hueName(s.hue).replace(/^./, (c) => c.toUpperCase()),
  tint: (s) => (s.tint ? `${s.tint}%` : 'True colors'),
  count: countText,
  colors: (s) => `Up to ${s.colors}`,
  smoothing: (s) => ['Off', 'Light', 'Medium', 'Strong'][s.smoothing],
};

const setPalette = (hue, tint) => {
  $('hue').value = hue;
  $('tint').value = tint;
  settingsChanged();
};
const moveMarker = setUpWheel($('wheel'), setPalette);

const labelSliders = (settings) => {
  for (const id of SLIDERS) {
    const input = $(id);
    const words = IN_WORDS[id](settings);
    $(`${id}-value`).textContent = words;
    input.setAttribute('aria-valuetext', words);
    input.style.setProperty('--fill', `${((input.value - input.min) / (input.max - input.min)) * 100}%`);
  }
  moveMarker(settings.hue, settings.tint);
  $('true-colors').hidden = !settings.tint;
};

// ---- live preview ----

let photoId = 0; // goes up with every new picture
let isSample = true;
let current = null; // {pattern, settings, key, isSample}: the last finished conversion
let built = null;
let price = 0; // dollars per skein
let canvasPrice = 0; // dollars per yard, for needlepoint

const keyOf = (settings) => JSON.stringify(settings) + photoId;
const pixelRatio = () => Math.min(3, devicePixelRatio || 1);

const drawPreview = () => {
  if (!current) return;
  const { pattern } = current;
  const fabric = $('fabric');
  fabric.hidden = false;
  const room = $('stage').getBoundingClientRect();
  const edge = room.width < 760 ? 10 : 20;
  const border = 2.5; // empty cloth around the design, in stitches
  const cell = Math.min((room.width - edge * 2) / (pattern.width + border * 2), (room.height - edge * 2) / (pattern.height + border * 2));
  const canvas = $('preview');
  drawStitches(pattern, canvas, Math.max(4, Math.min(20, Math.round(cell * pixelRatio()))));
  canvas.style.width = `${pattern.width * cell}px`;
  canvas.style.height = `${pattern.height * cell}px`;
  fabric.style.setProperty('--cell', `${cell}px`);
  fabric.style.setProperty('--margin', `${cell * border}px`);
};

const showEstimate = () => {
  if (!current) return;
  const { skeins, yards } = estimate(current.pattern);
  const bought = plural(skeins, 'skein');
  const used = `about ${plural(yards, 'yard')} used`;
  const { thread, canvas, total } = costs(current.pattern, price, canvasPrice);
  $('estimate-main').textContent = price ? dollars(total) : bought;
  $('estimate-detail').textContent = price
    ? `${canvas ? `Thread ${dollars(thread)}: ` : ''}${bought} at ${dollars(price)} each, ${used}. ` +
      `${canvas ? `Canvas ${dollars(canvas)}: a ${cutSize(current.pattern).join(' x ')} in piece. ` : ''}Estimate before tax.`
    : `Estimate, ${used}. Add a price to see the cost.`;
};

let announceTimer = 0;
const announce = () => {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const p = current.pattern;
    $('announce').textContent = `${finishedSize(p)}, ${p.width} by ${p.height} stitches, ${plural(p.palette.length, 'color')}. ${$('estimate-main').textContent}.`;
  }, 900);
};

const showPattern = (pattern, request) => {
  current = { pattern, ...request };
  drawPreview();
  $('threads').replaceChildren(
    ...pattern.palette.map((t) => {
      const strand = document.createElement('i');
      strand.style.backgroundColor = t.color;
      strand.style.flex = Math.sqrt(t.stitches);
      return strand;
    }),
  );
  $('fact-size').textContent = finishedSize(pattern);
  $('fact-count').textContent = countText(pattern);
  $('fact-grid').textContent = `${pattern.width} x ${pattern.height}`;
  $('fact-total').textContent = number(pattern.grid.length);
  $('fact-colors').textContent = pattern.palette.length;
  $('fact-lone').textContent = number(pattern.lone);
  $('build').disabled = false;
  showEstimate();
  announce();
};

const converter = createConverter(showPattern);

const settingsChanged = () => {
  const settings = readSettings();
  const key = keyOf(settings);
  labelSliders(settings);
  writeText('settings', JSON.stringify(settings));
  $('stale').hidden = !built || built.key === key;
  if (photoId) converter.request({ settings, key, isSample });
};

// Changing craft moves the sliders to that craft's usual settings, but keeps ones the person chose.
let craftBefore;
const craftChanged = () => {
  const craft = chosenCraft();
  const from = CRAFTS[craftBefore].start;
  const { start, counts } = CRAFTS[craft];
  const count = CRAFTS[craftBefore].counts[$('count').value];
  const nearest = counts.reduce((a, b) => (Math.abs(b - count) < Math.abs(a - count) ? b : a));
  fitCraft(craft, count === from.count ? start.count : nearest, $('size').value);
  for (const id of ['colors', 'smoothing']) if (+$(id).value === from[id]) $(id).value = start[id];
  craftBefore = craft;
  settingsChanged();
};

// ---- picture ----

const setPicture = (picture, sample) => {
  photoId++;
  isSample = sample;
  $('use-sample').hidden = sample;
  converter.setPhoto(picture);
  settingsChanged();
};
const resetPosition = () => {
  $('zoom').value = 1;
  $('panX').value = 50;
  $('panY').value = 50;
};

let opening = 0; // only the last picture asked for is used
const choosePicture = async (file) => {
  const turn = ++opening;
  $('photo-note').textContent = 'Opening your photo';
  let picture;
  try {
    picture = await openPicture(file);
  } catch {
    if (turn === opening) $('photo-note').textContent = CANNOT_OPEN;
    return;
  }
  if (turn !== opening) return;
  resetPosition();
  setPicture(picture, false);
  savePicture(picture);
  $('photo-note').textContent = PHOTO_NOTE;
};

const showSample = async (reset) => {
  const turn = ++opening;
  try {
    const picture = await openPicture(new URL('../sample/sample.png', import.meta.url).href);
    if (turn !== opening) return;
    if (reset) {
      // finish deleting before showing the sample, so a quick reload can't bring the photo back
      await deletePicture();
      if (turn !== opening) return;
      resetPosition();
    }
    setPicture(picture, true);
    $('photo-note').textContent = PHOTO_NOTE;
  } catch {
    if (turn === opening) $('photo-note').textContent = 'The sample did not load. Choose a photo, or reload the page.';
  }
};

// ---- built pattern ----

const art = document.createElement('canvas'); // the stitched picture on the cover
const pageOptions = () => ({ image: art, price, canvasPrice, blackAndWhite: $('chart-style').value === 'bw' });

const showSummary = () => {
  const p = built.pattern;
  const { skeins } = estimate(p);
  const pages = $('pages').childElementCount;
  $('summary').textContent =
    `${finishedSize(p)} on ${countText(p)}, ${plural(p.palette.length, 'color')}, ${plural(pages - 3, 'section')}, ${pages - 1} pages to print plus one full chart for screens. ` +
    `${plural(skeins, 'skein')}${price ? `, about ${dollars(costs(p, price, canvasPrice).total)} ${p.craft === 'needlepoint' && canvasPrice ? 'with canvas, ' : ''}before tax` : ''}.`;
};

// Pages are drawn as they come near the screen and dropped when they leave it. The largest pattern
// has over 80, far more than a phone can hold.
const pageDrawn = new Map(); // page element -> its page from pagesOf
const nearby = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      const page = pageDrawn.get(target);
      if (!isIntersecting) target.firstElementChild.replaceChildren();
      else if (page && !target.querySelector('canvas')) target.firstElementChild.replaceChildren(page.draw(screenSurface(page)).canvas);
    }
  },
  { rootMargin: '900px 0px' },
);

const showPages = () => {
  nearby.disconnect();
  pageDrawn.clear();
  const pages = pagesOf(built.pattern, pageOptions()).map((content) => {
    const page = document.createElement('div');
    page.className = 'page';
    page.tabIndex = 0;
    page.setAttribute('role', 'group');
    page.setAttribute('aria-label', content.label);
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.style.aspectRatio = `${content.width} / ${content.height}`;
    page.append(sheet);
    pageDrawn.set(page, content);
    return page;
  });
  $('pages').replaceChildren(...pages);
  for (const page of pages) nearby.observe(page);
  showSummary();
};

const priceChanged = () => {
  price = parsePrice($('price').value);
  canvasPrice = parsePrice($('canvas-price').value);
  writeText('price', $('price').value);
  writeText('canvas-price', $('canvas-price').value);
  showEstimate();
  if (!built) return;
  // only the cover shows the cost
  const cover = $('pages').firstElementChild;
  const [page] = pagesOf(built.pattern, pageOptions());
  pageDrawn.set(cover, page);
  if (cover.querySelector('canvas')) cover.firstElementChild.replaceChildren(page.draw(screenSurface(page)).canvas);
  showSummary();
};

const build = async () => {
  $('build').disabled = true;
  await converter.settled();
  const { pattern, settings, key } = current;
  const look = settings.tint ? `Colors moved toward ${hueName(settings.hue)}, ${settings.tint}%` : '';
  built = { key, pattern: { ...pattern, look, name: current.isSample ? 'Sample' : 'Photo' } };
  // phones refuse very large canvases, so big patterns get smaller stitches here
  const { width, height } = pattern;
  drawStitches(built.pattern, art, Math.min(12, Math.floor(Math.sqrt(6e6 / (width * height)))));
  $('stale').hidden = key === keyOf(readSettings());
  $('save-note').textContent = '';
  $('pattern').hidden = false;
  showPages();
  $('build').disabled = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('pattern-title').focus({ preventScroll: true });
  window.scrollTo({ top: $('pattern').getBoundingClientRect().top + scrollY, behavior: still ? 'auto' : 'smooth' });
};

const save = async () => {
  $('save').disabled = true;
  $('save-note').textContent = 'Making the PDF';
  try {
    const p = built.pattern;
    const pages = pagesOf(p, pageOptions());
    const result = await savePdf({
      id: JSON.stringify([built.key, $('chart-style').value, price, canvasPrice]),
      name: `${CRAFTS[p.craft].name.replace(' ', '-')}-${p.width}x${p.height}-${p.palette.length}-colors.pdf`,
      pages,
      art,
      onPage: (n) => ($('save-progress').textContent = `Page ${n} of ${pages.length}`),
    });
    $('save-note').textContent = {
      saved: 'Saved. Print at 100% or Fit to page on Letter paper. Page 2 is the full chart, for zooming in on a screen.',
      ready: 'Your PDF is ready. Press Save printable PDF once more to share it.',
      cancelled: '',
    }[result];
  } catch {
    $('save-note').textContent = 'The PDF was not saved. Press the button to try again.';
  }
  $('save-progress').textContent = '';
  $('save').disabled = false;
};

// ---- start ----

$('controls').onsubmit = (e) => e.preventDefault();
// choosing a color shows it at once, even if no strength was set yet
$('hue').addEventListener('input', () => {
  if ($('tint').value === '0') $('tint').value = 50;
});
for (const id of SLIDERS) $(id).addEventListener('input', settingsChanged);
$('true-colors').onclick = () => {
  setPalette($('hue').value, 0);
  $('tint').focus(); // the button hides itself
};
for (const radio of crafts) radio.addEventListener('change', craftChanged);
for (const control of [$('size'), ...shapes]) control.addEventListener('change', settingsChanged);
for (const id of ['price', 'canvas-price']) $(id).addEventListener('input', priceChanged);
$('choose').onclick = () => $('file').click();
$('file').onchange = ({ target }) => {
  const [file] = target.files;
  target.value = '';
  if (file) choosePicture(file);
};
$('use-sample').onclick = () => showSample(true);
$('build').onclick = build;
$('chart-style').onchange = showPages;
$('save').onclick = save;
new ResizeObserver(drawPreview).observe($('stage'));

fitCraft('cross', CRAFTS.cross.start.count, DEFAULT_SIZE);
restoreSettings();
craftBefore = chosenCraft();
labelSliders(readSettings());
// an emptied field is remembered as no price; only a first visit gets the typical one
$('price').value = readText('price') ?? TYPICAL_PRICE;
$('canvas-price').value = readText('canvas-price') ?? TYPICAL_CANVAS_PRICE;
price = parsePrice($('price').value);
canvasPrice = parsePrice($('canvas-price').value);
setUpShare($);
setUpWindow($('settings-window'), { open: [$('settings'), $('change-price')], close: $('settings-close') });
setUpInstall($('install'), $('install-hint'));
setUpOffline($('update'), $('update-now'));

const firstTurn = opening;
const saved = await loadPicture();
if (opening === firstTurn) {
  if (saved) setPicture(saved, false);
  else showSample(false);
}
