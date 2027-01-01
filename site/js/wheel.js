// The color wheel: direction picks a color and distance from the center picks how strongly to use it.
// It is a faster way to set the two sliders beside it, which do the same job by keyboard.
const CENTER = 10; // percent; a press this close to the middle means no change

/** Calls `onPick(hue, strength)` while the wheel is pressed or dragged. Returns a function that moves the marker. */
export const setUpWheel = (wheel, onPick) => {
  const marker = wheel.firstElementChild;
  // the ring shows the same hues the palette moves toward
  const stops = Array.from({ length: 25 }, (_, i) => `lch(68% 58 ${(i * 15) % 360})`);
  wheel.style.setProperty('--ring', `conic-gradient(from 90deg, ${stops.join(', ')})`);

  const pick = (e) => {
    const box = wheel.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    const strength = Math.min(100, (Math.hypot(x, y) / (box.width / 2)) * 100);
    const hue = (Math.atan2(y, x) * 180) / Math.PI;
    onPick((Math.round(hue / 5) * 5 + 360) % 360, strength < CENTER ? 0 : Math.round(strength / 5) * 5);
  };
  wheel.addEventListener('pointerdown', (e) => {
    wheel.setPointerCapture(e.pointerId);
    pick(e);
  });
  wheel.addEventListener('pointermove', (e) => wheel.hasPointerCapture(e.pointerId) && pick(e));

  return (hue, strength) => {
    const angle = (hue * Math.PI) / 180;
    marker.style.left = `${50 + (Math.cos(angle) * strength) / 2}%`;
    marker.style.top = `${50 + (Math.sin(angle) * strength) / 2}%`;
  };
};
