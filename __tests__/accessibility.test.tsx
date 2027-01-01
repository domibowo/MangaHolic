/**
 * @format
 */
import { Image, Text, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import ChapterCard from '../src/components/ChapterCard';
import ContinueCard from '../src/components/ContinueCard';
import ScrollTopButton from '../src/components/ScrollTopButton';
import Shelf from '../src/components/Shelf';
import LibraryScreen from '../src/screens/Library';
import MangaDetailScreen from '../src/screens/MangaDetail';
import ReaderScreen from '../src/screens/Reader';
import SearchScreen from '../src/screens/Search';
import { darkPalette, lightPalette, type Palette } from '../src/utils/palette';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** `Pressable` yang sebenarnya, bukan komponen lain yang kebetulan punya `onPress`. */
const isButton = (node: any) =>
  typeof node.props.onPress === 'function' &&
  (node.type?.displayName ?? node.type?.name) === 'Pressable';

/** Pasangan teks / latar yang benar-benar dipakai di app. */
const TEXT_PAIRS: [keyof Palette, keyof Palette][] = [
  ...(['ink', 'ink-secondary', 'ink-muted', 'ink-faint'] as const).flatMap(
    (text) =>
      (['canvas', 'surface', 'surface-soft'] as const).map(
        (background): [keyof Palette, keyof Palette] => [text, background],
      ),
  ),
  ['success', 'success-soft'],
  ['warning', 'warning-soft'],
  ['error', 'error-soft'],
  ['accent-teal', 'teal-soft'],
  ['accent-coral', 'coral-soft'],
  ['accent-rose', 'rose-soft'],
  ['accent-sky', 'sky-soft'],
];

/**
 * Tinggi area sentuh dalam pt. NativeWind di HP memakai 1rem = 14, jadi
 * `h-11` hanya 38,5 pt, bukan 44.
 */
function touchHeight(button: any) {
  const className: string = button.props.className ?? '';
  const pixels = className.match(/(?:^|\s)(?:min-)?h-\[(\d+)px\]/);
  const scale = className.match(/(?:^|\s)h-(\d+)(?:\s|$)/);
  const height = pixels ? Number(pixels[1]) : scale ? Number(scale[1]) * 0.25 * 14 : 0;
  const slop = button.props.hitSlop ?? 0;
  return height + (typeof slop === 'number' ? slop * 2 : (slop.top ?? 0) + (slop.bottom ?? 0));
}

const iconButtons = (renderer: any) =>
  renderer.root
    .findAll(isButton)
    .filter((button: any) => button.findAllByType(Text).length === 0);

describe.each([
  ['light', lightPalette],
  ['dark', darkPalette],
])('%s theme', (_name, palette) => {
  test.each(TEXT_PAIRS)('%s text on %s has at least 4.5:1 contrast', (text, background) => {
    expect(contrast(palette[text], palette[background])).toBeGreaterThanOrEqual(4.5);
  });
});

test('every button on the manga page has a name a screen reader can say', async () => {
  fakeProxy((url) => {
    if (url.pathname.endsWith('/aggregate')) {
      return { body: { volumes: {} } };
    }
    return { status: 500, body: { errors: [] } };
  });
  const props: any = { navigation: { goBack: jest.fn() }, route: { params: { mangaId: 'm1' } } };
  const metrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, left: 0, right: 0, bottom: 0 },
  };
  const renderer = await renderWithStore(
    <SafeAreaProvider initialMetrics={metrics}>
      <MangaDetailScreen {...props} />
    </SafeAreaProvider>,
    createTestStore(),
  );

  const buttons = renderer.root.findAll(isButton);
  // Tanpa ini test bisa lolos hanya karena tidak menemukan tombol sama sekali.
  expect(buttons.length).toBeGreaterThanOrEqual(2);
  const unnamed = buttons.filter(
    (button) => !button.props.accessibilityLabel && button.findAllByType(Text).length === 0,
  );

  expect(unnamed).toHaveLength(0);
  expect(iconButtons(renderer).map(touchHeight).filter((height: number) => height < 44)).toEqual([]);
});

test('every button in the Reader has a name, and each page is announced', async () => {
  fakeProxy((url) => {
    if (url.pathname.startsWith('/at-home/')) {
      return {
        body: { baseUrl: 'https://pages.test', chapter: { hash: 'h', data: ['1.png'], dataSaver: [] } },
      };
    }
    if (url.pathname.startsWith('/chapter/')) {
      return {
        body: {
          data: {
            id: 'c1',
            type: 'chapter',
            relationships: [],
            attributes: { chapter: '1', title: null, translatedLanguage: 'en', externalUrl: null },
          },
        },
      };
    }
    return { body: { volumes: {} } };
  });
  const props: any = {
    navigation: { goBack: jest.fn() },
    route: { params: { mangaId: 'm1', chapterId: 'c1' } },
  };
  const renderer = await renderWithStore(<ReaderScreen {...props} />, createTestStore());
  await waitFor(() => expect(screenText(renderer)).toContain('1 / 1'));

  const buttons = renderer.root.findAll(isButton);
  expect(buttons.length).toBeGreaterThanOrEqual(3);
  const unnamed = buttons.filter(
    (button) => !button.props.accessibilityLabel && button.findAllByType(Text).length === 0,
  );
  expect(unnamed).toHaveLength(0);
  expect(renderer.root.findAllByType(Image)[0].props.accessibilityLabel).toBe('Page 1 of 1');
  expect(iconButtons(renderer).map(touchHeight).filter((height: number) => height < 44)).toEqual([]);
});

test('the Library tabs and the delete button are big enough to tap', async () => {
  fakeProxy(() => ({ status: 500, body: { errors: [] } }));
  const chapter = {
    chapterId: 'c1',
    mangaId: 'm1',
    mangaTitle: 'Test Manga',
    chapterLabel: 'Chapter 1',
    chapterNumber: 1,
    scanlationGroups: [],
    files: [],
    bytes: 0,
  };
  const props: any = { navigation: { navigate: jest.fn() }, route: { params: undefined } };
  const renderer = await renderWithStore(
    <LibraryScreen {...props} />,
    createTestStore([], undefined, undefined, [chapter]),
  );
  const tab = renderer.root.findAll(
    (node) => isButton(node) && node.props.accessibilityLabel === 'Downloads',
  )[0];
  await ReactTestRenderer.act(async () => tab.props.onPress());

  const buttons = renderer.root
    .findAll(isButton)
    .filter((button: any) =>
      /^(Bookmarks|Downloads|Remove download of Chapter 1)$/.test(
        button.props.accessibilityLabel,
      ),
    );

  expect(buttons).toHaveLength(3);
  expect(buttons.map(touchHeight).filter((height: number) => height < 44)).toEqual([]);
});

test('the scroll to top button is big enough to tap', async () => {
  const renderer = await renderWithStore(
    <ScrollTopButton onPress={() => {}} />,
    createTestStore(),
  );

  const heights = iconButtons(renderer).map(touchHeight);

  expect(heights).toHaveLength(1);
  expect(heights[0]).toBeGreaterThanOrEqual(44);
});

describe('large system text', () => {
  /** Kotak bertinggi tetap yang berisi teks: isinya terpotong saat huruf diperbesar. */
  const heightLocked = (renderer: ReactTestRenderer.ReactTestRenderer) =>
    renderer.root
      .findAll((node) => {
        const fixed =
          /(^|\s)h-(\[\d+px\]|\d+)(\s|$)/.test(node.props.className ?? '') ||
          typeof node.props.style?.height === 'number';
        return fixed && node.findAllByType(Text).length + node.findAllByType(TextInput).length > 0;
      })
      .map((node) => node.props.className ?? node.props.style);

  const render = async (element: React.ReactElement) => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(element);
    });
    return renderer;
  };

  test('lets the Browse cards and shelves grow', async () => {
    const renderer = await render(
      <Shelf
        title="New chapters"
        testID="shelf"
        height={152}
        isLoading={false}
        isError={false}
        isEmpty={false}
        onRetry={jest.fn()}>
        <ChapterCard title="A long title" coverUrl={null} subtitle="Ch. 1" onPress={jest.fn()} />
        <ContinueCard
          title="A long title"
          coverUrl={null}
          details={['Chapter 1', 'Page 2']}
          onPress={jest.fn()}
        />
      </Shelf>,
    );

    expect(heightLocked(renderer)).toEqual([]);
  });

  // Satu baris saja membuat nomor chapter hilang jadi "Chapte…".
  test('lets the chapter on a card wrap instead of cutting off its number', async () => {
    const renderer = await render(
      <>
        <ChapterCard title="T" coverUrl={null} subtitle="Ch. 101 · 1m ago" onPress={jest.fn()} />
        <ContinueCard title="T" coverUrl={null} details={['Chapter 420']} onPress={jest.fn()} />
      </>,
    );

    for (const line of ['Ch. 101 · 1m ago', 'Chapter 420']) {
      const [text] = renderer.root.findAllByType(Text).filter((t) => t.props.children === line);
      expect(text.props.numberOfLines).toBe(2);
    }
  });

  test('lets the search box grow', async () => {
    fakeProxy(() => ({ body: { data: [], total: 0 } }));
    const navigation: any = { navigate: jest.fn() };
    const renderer = await renderWithStore(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}>
        <SearchScreen navigation={navigation} route={{} as any} />
      </SafeAreaProvider>,
      createTestStore(),
    );

    expect(renderer.root.findAllByType(TextInput)).toHaveLength(1);
    expect(heightLocked(renderer)).toEqual([]);
  });
});
