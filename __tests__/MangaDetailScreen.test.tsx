/**
 * @format
 */
import { FlatList, StyleSheet } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import MangaDetailScreen from '../src/screens/MangaDetail';
import { MANGADEX_PROXY_BASE_URL } from '../src/api/config';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const volume = (name: string, chapters: string[]) => ({
  volume: name,
  count: chapters.length,
  chapters: Object.fromEntries(
    chapters.map((chapter) => [
      chapter,
      { chapter, id: `c${chapter}`, others: [], count: 1 },
    ]),
  ),
});

function detailReply(url: URL) {
  if (url.pathname.endsWith('/aggregate')) {
    return {
      body: {
        result: 'ok',
        volumes: {
          none: volume('none', ['10', '5']),
          '2': volume('2', ['4.5', '4']),
          '1': volume('1', ['2', '1']),
        },
      },
    };
  }
  return {
    body: {
      data: {
        id: 'm1',
        type: 'manga',
        attributes: {
          title: { en: 'Tsukimichi' },
          altTitles: [],
          description: {},
          status: 'ongoing',
          tags: [],
        },
        relationships: [{ id: 'a1', type: 'cover_art', attributes: { fileName: 'cover.jpg' } }],
      },
    },
  };
}

async function renderDetail(
  insetTop: number,
  lastRead?: Record<string, { chapterId: string; page: number }>,
  navigation = { navigate: jest.fn(), goBack: jest.fn() },
) {
  fakeProxy(detailReply);
  const props: any = {
    navigation,
    route: { params: { mangaId: 'm1' } },
  };
  const renderer = await renderWithStore(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 402, height: 874 },
        insets: { top: insetTop, bottom: 0, left: 0, right: 0 },
      }}>
      <MangaDetailScreen {...props} />
    </SafeAreaProvider>,
    createTestStore([], lastRead),
  );
  await waitFor(() => expect(screenText(renderer)).toContain('Vol. 1 Ch. 1'));
  return renderer;
}

async function scrollTo(renderer: ReactTestRenderer.ReactTestRenderer, y: number) {
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(FlatList).props.onScroll!({
      nativeEvent: { contentOffset: { x: 0, y } },
    } as any);
  });
}

/** Opacity bar judul yang menempel di atas, sebagaimana dirender. */
function headerOpacity(renderer: ReactTestRenderer.ReactTestRenderer) {
  const [bar] = renderer.root.findAll(
    (node) =>
      typeof node.type === 'string' &&
      StyleSheet.flatten(node.props.style)?.opacity !== undefined,
  );
  return StyleSheet.flatten(bar.props.style).opacity;
}

// Cover 320, bar 56: header baru boleh muncul saat sisa cover yang terlihat
// sudah setinggi header (inset atas + 56).
test.each([
  ['Dynamic Island', 62, 202],
  ['status bar Android', 24, 240],
])(
  'keeps the header hidden while the cover shows below it, then solid (%s)',
  async (_, insetTop, threshold) => {
    const renderer = await renderDetail(insetTop);

    await scrollTo(renderer, threshold - 2);
    expect(headerOpacity(renderer)).toBe(0);

    await scrollTo(renderer, threshold);
    expect(headerOpacity(renderer)).toBe(1);

    await scrollTo(renderer, 3000);
    expect(headerOpacity(renderer)).toBe(1);

    await scrollTo(renderer, 0);
    expect(headerOpacity(renderer)).toBe(0);
  },
);

const chapterLabels = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  screenText(renderer).match(/Vol\. [\d.]+ Ch\. [\d.]+|Chapter [\d.]+/g);

async function pressButton(renderer: ReactTestRenderer.ReactTestRenderer, label: string) {
  // Dicari lewat role, bukan tipe `Pressable`: NativeWind membungkus komponennya.
  const [button] = renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === 'button' &&
      typeof node.props.onPress === 'function' &&
      node.findAll((child) => child.props.children === label).length > 0,
  );
  await ReactTestRenderer.act(async () => {
    button.props.onPress();
  });
}

const NEWEST_FIRST = [
  'Chapter 10',
  'Chapter 5',
  'Vol. 2 Ch. 4.5',
  'Vol. 2 Ch. 4',
  'Vol. 1 Ch. 2',
  'Vol. 1 Ch. 1',
];

test('keeps the original cover upload for the large hero image', async () => {
  const renderer = await renderDetail(62);

  const [hero] = renderer.root.findAll((node) => typeof node.props.source?.uri === 'string');

  expect(hero.props.source.uri).toBe(`${MANGADEX_PROXY_BASE_URL}/covers/m1/cover.jpg`);
});

test('lists the newest chapter first, including ones that have no volume yet', async () => {
  const renderer = await renderDetail(62);

  expect(chapterLabels(renderer)).toEqual(NEWEST_FIRST);
});

test('switches between newest first and oldest first', async () => {
  const renderer = await renderDetail(62);

  await pressButton(renderer, 'Newest first');
  expect(chapterLabels(renderer)).toEqual([...NEWEST_FIRST].reverse());

  await pressButton(renderer, 'Oldest first');
  expect(chapterLabels(renderer)).toEqual(NEWEST_FIRST);
});

test('offers to continue from the last chapter read', async () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  const renderer = await renderDetail(62, { m1: { chapterId: 'c4', page: 3 } }, navigation);

  await pressButton(renderer, 'Continue Vol. 2 Ch. 4');

  expect(navigation.navigate).toHaveBeenCalledWith('Reader', { mangaId: 'm1', chapterId: 'c4' });
});

test('has no continue button before anything is read', async () => {
  const renderer = await renderDetail(62);

  expect(screenText(renderer)).not.toContain('Continue');
});
