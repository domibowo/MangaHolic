// Hitungan zoom halaman Reader. Dipakai di thread UI, jadi tiap fungsi worklet.
export const MAX_SCALE = 4;
export const DOUBLE_TAP_SCALE = 2.5;

export function clampScale(scale: number) {
  'worklet';
  return Math.min(MAX_SCALE, Math.max(1, scale));
}

/** Geseran dibatasi supaya tepi halaman tidak masuk melewati tepi layar. */
export function clampOffset(offset: number, size: number, scale: number) {
  'worklet';
  const limit = (size * (scale - 1)) / 2;
  return Math.min(limit, Math.max(-limit, offset));
}

/**
 * Geseran baru supaya `point` (diukur dari tepi) tetap di bawah jari saat skala
 * dikalikan `ratio`.
 */
export function offsetAfterZoom(point: number, size: number, offset: number, ratio: number) {
  'worklet';
  const fromCenter = point - size / 2;
  return fromCenter - (fromCenter - offset) * ratio;
}
