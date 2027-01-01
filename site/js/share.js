// The Share window: a QR code, a text message and a copy button, all for the app's own address.
import { qrCode } from './qr.js';
import { setUpWindow } from './window.js';

const BORDER = 4; // blank squares a scanner needs around the code

const drawCode = (canvas, text) => {
  const code = qrCode(text);
  const z = 12;
  canvas.width = canvas.height = (code.length + BORDER * 2) * z;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#16233d';
  code.forEach((row, y) => row.forEach((dark, x) => dark && c.fillRect((x + BORDER) * z, (y + BORDER) * z, z, z)));
};

export const setUpShare = ($) => {
  const link = new URL('./', location.href).href;
  $('share-link').textContent = link;
  // this form of address fills in the message on both iPhone and Android
  $('share-text').href = `sms:?&body=${encodeURIComponent(`Turn a photo into a cross stitch or needlepoint pattern with StitchCraft: ${link}`)}`;
  try {
    drawCode($('share-code'), link);
  } catch {
    $('share-scan').hidden = true;
  }

  setUpWindow($('share-window'), {
    open: [$('share')],
    close: $('share-close'),
    onOpen: () => ($('share-note').textContent = ''),
  });
  $('share-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      $('share-note').textContent = 'Link copied.';
    } catch {
      getSelection().selectAllChildren($('share-link'));
      $('share-note').textContent = 'The link is selected. Copy it from here.';
    }
  };
};
