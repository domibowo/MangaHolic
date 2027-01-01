/**
 * @format
 */
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import ReactTestRenderer from 'react-test-renderer';

import ReaderScreen from '../src/screens/Reader';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

function hostedChapter(pageCount = 2) {
  return fakeProxy((url) => {
    if (url.pathname === '/chapter/c1') {
      return {
        body: {
          data: {
            id: 'c1',
            type: 'chapter',
            relationships: [],
            attributes: {
              chapter: '1',
              title: null,
              translatedLanguage: 'en',
              publishAt: '2026-01-01T00:00:00+00:00',
              externalUrl: null,
              pages: pageCount,
            },
          },
        },
      };
    }
    if (url.pathname.startsWith('/at-home/')) {
      const data = Array.from({ length: pageCount }, (_, i) => `${i + 1}.png`);
      return { body: { baseUrl: 'https://pages.test', chapter: { hash: 'h', data, dataSaver: data } } };
    }
    return { body: { volumes: {} } };
  });
}

async function openReader(store = createTestStore()) {
  const props: any = {
    navigation: { goBack: jest.fn(), replace: jest.fn() },
    route: { params: { mangaId: 'manga-1', chapterId: 'c1' } },
  };
  const renderer = await renderWithStore(<ReaderScreen {...props} />, store);
  await waitFor(() => expect(screenText(renderer)).toContain('1 / 2'));
  return { renderer, store };
}

const byLabel = (renderer: ReactTestRenderer.ReactTestRenderer, label: string) =>
  renderer.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )[0];

const tints = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  renderer.root.findAllByType(View).filter((view) => view.props.testID === 'reading-tint');

describe('warm reading mode', () => {
  test('is off until turned on, and is remembered', async () => {
    hostedChapter();
    const { renderer, store } = await openReader();
    expect(tints(renderer)).toHaveLength(0);
    expect(byLabel(renderer, 'Warm reading mode').props.accessibilityState).toEqual({
      selected: false,
    });

    ReactTestRenderer.act(() => byLabel(renderer, 'Warm reading mode').props.onPress());

    expect(store.getState().settings.readingTint).toBe(true);
    const [tint] = tints(renderer);
    // Tidak boleh menelan sentuhan: geser dan ketuk tetap ke halaman.
    expect(tint.props.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(tint.props.style).mixBlendMode).toBe('multiply');

    ReactTestRenderer.act(() => byLabel(renderer, 'Warm reading mode').props.onPress());
    expect(tints(renderer)).toHaveLength(0);
  });

  test('uses a plain see-through layer on Android 9 and older', async () => {
    const original = { os: Platform.OS, version: Platform.Version };
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    Object.defineProperty(Platform, 'Version', { configurable: true, get: () => 28 });
    try {
      hostedChapter();
      const { renderer } = await openReader();
      ReactTestRenderer.act(() => byLabel(renderer, 'Warm reading mode').props.onPress());

      const style = StyleSheet.flatten(tints(renderer)[0].props.style);
      expect(style.mixBlendMode).toBeUndefined();
      expect(style.backgroundColor).toMatch(/^rgba\(/);
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, get: () => original.os });
      Object.defineProperty(Platform, 'Version', { configurable: true, get: () => original.version });
    }
  });
});

describe('warm reading strength', () => {
  const slider = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    renderer.root.findAll(
      (node) =>
        node.props.accessibilityLabel === 'Warmth' &&
        typeof node.props.onValueChange === 'function',
    )[0];
  const tintColor = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    StyleSheet.flatten(tints(renderer)[0].props.style).backgroundColor;
  const press = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    ReactTestRenderer.act(() => byLabel(renderer, 'Warm reading mode').props.onPress());
  const slideTo = (renderer: ReactTestRenderer.ReactTestRenderer, value: number) =>
    ReactTestRenderer.act(() => slider(renderer).props.onValueChange(value));

  test('offers a slider only while warm mode is on, starting at the usual tint', async () => {
    hostedChapter();
    const { renderer } = await openReader();
    expect(slider(renderer)).toBeUndefined();

    press(renderer);

    expect(slider(renderer).props.value).toBe(0.5);
    expect(tintColor(renderer)).toBe('rgb(244, 220, 180)');
  });

  test('makes the tint weaker or stronger and remembers it', async () => {
    hostedChapter();
    const { renderer, store } = await openReader();
    press(renderer);

    slideTo(renderer, 1);
    expect(tintColor(renderer)).toBe('rgb(233, 185, 105)');
    slideTo(renderer, 0.2);
    expect(tintColor(renderer)).toBe('rgb(251, 241, 225)');
    expect(store.getState().settings.readingTintStrength).toBe(0.2);

    press(renderer);
    press(renderer);
    expect(tintColor(renderer)).toBe('rgb(251, 241, 225)');
    expect(slider(renderer).props.value).toBe(0.2);
  });

  test('scales the see-through layer on Android 9 and older too', async () => {
    const original = { os: Platform.OS, version: Platform.Version };
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    Object.defineProperty(Platform, 'Version', { configurable: true, get: () => 28 });
    try {
      hostedChapter();
      const { renderer } = await openReader();
      press(renderer);
      expect(tintColor(renderer)).toBe('rgba(214, 137, 16, 0.16)');

      slideTo(renderer, 1);
      expect(tintColor(renderer)).toBe('rgba(214, 137, 16, 0.32)');
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, get: () => original.os });
      Object.defineProperty(Platform, 'Version', { configurable: true, get: () => original.version });
    }
  });
});

describe('page zoom', () => {
  const canSwipe = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    renderer.root.findByType(FlatList).props.scrollEnabled;

  const fire = async (testID: string, events: object[] = [{}]) => {
    await ReactTestRenderer.act(async () => {
      fireGestureHandler(getByGestureTestId(testID), events);
      await new Promise<void>((resolve) => setTimeout(resolve, 10));
    });
  };

  const pinchTo = (scale: number) =>
    fire('page-0-pinch', [
      { state: State.BEGAN },
      { state: State.ACTIVE, scale: 1, focalX: 0, focalY: 0 },
      { state: State.ACTIVE, scale, focalX: 0, focalY: 0 },
      { state: State.END, scale, focalX: 0, focalY: 0 },
    ]);

  // Tanpa batas jarak, geseran cepat untuk pindah halaman ikut dihitung sebagai
  // ketukan (ditemukan di Android: toolbar hilang-timbul tiap geser).
  test('does not count a moving finger as a tap', async () => {
    hostedChapter();
    await openReader();

    for (const id of ['page-0-tap', 'page-0-double-tap']) {
      const { maxDist } = getByGestureTestId(id).config as { maxDist?: number };
      expect(maxDist).toBeGreaterThan(0);
      expect(maxDist).toBeLessThanOrEqual(20);
    }
  });

  test('stops page swiping while a page is pinched larger', async () => {
    hostedChapter();
    const { renderer } = await openReader();
    expect(canSwipe(renderer)).toBe(true);

    await pinchTo(2);
    expect(canSwipe(renderer)).toBe(false);

    // Dicubit kembali sampai ukuran awal (0.5 x 2).
    await pinchTo(0.5);
    expect(canSwipe(renderer)).toBe(true);
  });

  test('zooms in and back out with a double tap', async () => {
    hostedChapter();
    const { renderer } = await openReader();

    await fire('page-0-double-tap');
    expect(canSwipe(renderer)).toBe(false);

    await fire('page-0-double-tap');
    expect(canSwipe(renderer)).toBe(true);
  });

  test('still hides and shows the toolbar with a single tap', async () => {
    hostedChapter();
    const { renderer } = await openReader();

    await fire('page-0-tap');
    expect(screenText(renderer)).not.toContain('1 / 2');

    await fire('page-0-tap');
    expect(screenText(renderer)).toContain('1 / 2');
  });
});
