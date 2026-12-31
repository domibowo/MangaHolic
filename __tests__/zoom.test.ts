import { clampOffset, clampScale, offsetAfterZoom } from '../src/utils/zoom';

test('keeps the scale between 1 and 4', () => {
  expect(clampScale(0.4)).toBe(1);
  expect(clampScale(2.2)).toBe(2.2);
  expect(clampScale(9)).toBe(4);
});

test('cannot drag a page edge past the screen edge', () => {
  // Lebar 400 pada skala 2 menonjol 200 di tiap sisi.
  expect(clampOffset(500, 400, 2)).toBe(200);
  expect(clampOffset(-500, 400, 2)).toBe(-200);
  expect(clampOffset(50, 400, 2)).toBe(50);
  expect(clampOffset(50, 400, 1)).toBe(0);
});

test('keeps the touched point under the finger while zooming', () => {
  // Titik tengah tidak bergeser.
  expect(offsetAfterZoom(200, 400, 0, 2)).toBe(0);
  // Titik 100 ada 100 di kiri tengah; diperbesar 2x ia akan lari 100 lagi.
  expect(offsetAfterZoom(100, 400, 0, 2)).toBe(100);
  // Geseran yang sudah ada ikut diperbesar.
  expect(offsetAfterZoom(200, 400, 50, 2)).toBe(100);
});
