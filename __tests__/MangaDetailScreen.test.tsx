/**
 * @format
 */
import { FlatList, Linking, StyleSheet } from 'react-native';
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

/** `id chapter -> readableAt`, dibagi menurut `offset` seperti `/feed`. */
type FeedDates = Record<number, Record<string, string>>;

function feedReply(url: URL, dates: FeedDates | 'fail') {
  if (dates === 'fail') {
    return { status: 500, body: { errors: [{ detail: 'boom' }] } };
  }
  const page = dates[Number(url.searchParams.get('offset'))] ?? {};
  return {
    body: {
      data: Object.entries(page).map(([id, readableAt]) => ({
        id,
        type: 'chapter',
        attributes: { readableAt },
      })),
      total: Object.keys(dates).length > 1 ? 501 : Object.keys(page).length,
    },
  };
}

function detailReply(url: URL, dates: FeedDates | 'fail') {
  if (url.pathname.endsWith('/feed')) {
    return feedReply(url, dates);
  }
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
        relationships: [
          { id: 'a1', type: 'cover_art', attributes: { fileName: 'cover.jpg' } },
          { id: 'p1', type: 'author', attributes: { name: 'Tsuchii' } },
          { id: 'p1', type: 'artist', attributes: { name: 'Tsuchii' } },
          { id: 'p2', type: 'artist', attributes: { name: 'Zale' } },
        ],
      },
    },
  };
}

async function renderDetail(
  insetTop: number,
  lastRead?: Record<string, { chapterId: string; page: number }>,
  navigation = { navigate: jest.fn(), goBack: jest.fn() },
  dates: FeedDates | 'fail' = {},
  insetBottom = 0,
) {
  const requests = fakeProxy((url) => detailReply(url, dates));
  const props: any = {
    navigation,
    route: { params: { mangaId: 'm1' } },
  };
  const renderer = await renderWithStore(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 402, height: 874 },
        insets: { top: insetTop, bottom: insetBottom, left: 0, right: 0 },
      }}>
      <MangaDetailScreen {...props} />
    </SafeAreaProvider>,
    createTestStore([], lastRead),
  );
  await waitFor(() => expect(screenText(renderer)).toContain('Vol. 1 Ch. 1'));
  return Object.assign(renderer, { requests });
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

test('shows when each English chapter was uploaded, recent ones as an age', async () => {
  const renderer = await renderDetail(62, undefined, undefined, {
    0: {
      c10: new Date(Date.now() - 2 * 3600_000).toISOString(),
      c5: '2020-12-13T12:00:00+00:00',
    },
  });

  await waitFor(() => expect(screenText(renderer)).toContain('Chapter 102h ago'));
  expect(screenText(renderer)).toContain('Chapter 5Dec 13, 2020');
  const feed = renderer.requests.find((url) => url.pathname.endsWith('/feed'))!;
  expect(feed.searchParams.getAll('translatedLanguage[]')).toEqual(['en']);
});

// Satu balasan `/feed` paling banyak 500 chapter.
test('gets the dates of chapters past the first page too', async () => {
  const renderer = await renderDetail(62, undefined, undefined, {
    0: { c10: '2021-03-05T12:00:00+00:00' },
    500: { c1: '2019-01-09T12:00:00+00:00' },
  });

  await waitFor(() => expect(screenText(renderer)).toContain('Vol. 1 Ch. 1Jan 9, 2019'));
});

test('still lists the chapters when their dates cannot be loaded', async () => {
  const renderer = await renderDetail(62, undefined, undefined, 'fail');
  await ReactTestRenderer.act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

  expect(chapterLabels(renderer)).toEqual(NEWEST_FIRST);
});

type Reply = { status?: number; body: unknown };

/** Tanpa menunggu daftar chapter, untuk keadaan gagal / kosong. */
async function openDetail(reply: (url: URL) => Reply | Promise<Reply>) {
  fakeProxy(reply);
  const props: any = {
    navigation: { navigate: jest.fn(), goBack: jest.fn() },
    route: { params: { mangaId: 'm1' } },
  };
  return renderWithStore(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 402, height: 874 },
        insets: { top: 62, bottom: 0, left: 0, right: 0 },
      }}>
      <MangaDetailScreen {...props} />
    </SafeAreaProvider>,
    createTestStore(),
  );
}

const DOWN = { status: 500, body: { errors: [{ detail: 'boom' }] } };
const DATES = { 0: { c10: '2020-12-13T12:00:00+00:00' } };

const isAggregate = (url: URL) => url.pathname.endsWith('/aggregate');
const isDetail = (url: URL) => url.pathname.endsWith('/manga/m1');

const tick = () =>
  ReactTestRenderer.act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

test('says when the chapter list cannot be loaded, and retries it', async () => {
  let offline = true;
  const retry = deferred();
  const renderer = await openDetail((url) => {
    if (isDetail(url)) {
      return detailReply(url, DATES);
    }
    if (offline) {
      return DOWN;
    }
    return retry.promise.then(() => detailReply(url, DATES));
  });
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load chapters."));
  expect(screenText(renderer)).toContain('Tsukimichi');
  expect(screenText(renderer)).not.toContain('Newest first');

  offline = false;
  await pressButton(renderer, 'Try again');
  await tick();
  // Selagi dicoba lagi, pesan gagal tidak boleh tertinggal.
  expect(screenText(renderer)).not.toContain("Couldn't load chapters.");

  await ReactTestRenderer.act(async () => retry.release());
  await waitFor(() => expect(chapterLabels(renderer)).toHaveLength(NEWEST_FIRST.length));
  // Tanggalnya ikut dicoba lagi.
  await waitFor(() => expect(screenText(renderer)).toContain('Dec 13, 2020'));
});

test('says when a manga has no English chapters, without flashing it while loading', async () => {
  const chapters = deferred();
  const renderer = await openDetail((url) =>
    isAggregate(url)
      ? chapters.promise.then(() => ({ body: { result: 'ok', volumes: [] } }))
      : detailReply(url, {}),
  );
  await waitFor(() => expect(screenText(renderer)).toContain('Tsukimichi'));
  expect(screenText(renderer)).not.toContain('No English chapters yet.');

  await ReactTestRenderer.act(async () => chapters.release());

  await waitFor(() => expect(screenText(renderer)).toContain('No English chapters yet.'));
  expect(screenText(renderer)).not.toContain('Try again');
  expect(screenText(renderer)).not.toContain('Newest first');
});

test('offers to try again when the manga itself cannot be loaded', async () => {
  let offline = true;
  const renderer = await openDetail((url) => (offline ? DOWN : detailReply(url, {})));
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load manga details."));
  // Satu tombol untuk semuanya, bukan dua pesan gagal bertumpuk.
  expect(screenText(renderer)).not.toContain("Couldn't load chapters.");

  offline = false;
  await pressButton(renderer, 'Try again');

  await waitFor(() => expect(screenText(renderer)).toContain('Tsukimichi'));
  await waitFor(() => expect(chapterLabels(renderer)).toHaveLength(NEWEST_FIRST.length));
});

test('formats the description and opens its links in the browser', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  const renderer = await openDetail((url) => {
    const reply: any = detailReply(url, {});
    if (isDetail(url)) {
      reply.body.data.attributes.description = {
        en: '**Note:** see [the publisher](https://example.com/p).',
      };
    }
    return reply;
  });
  await waitFor(() => expect(screenText(renderer)).toContain('Note: see the publisher.'));

  await ReactTestRenderer.act(async () => {
    const [link] = renderer.root.findAll(
      (node) => node.props.accessibilityRole === 'link' && typeof node.props.onPress === 'function',
    );
    link.props.onPress();
  });

  expect(openURL).toHaveBeenCalledWith('https://example.com/p');
});

// Tab bar disembunyikan di sini, jadi layar ini sendiri yang harus menjauhkan
// chapter terakhir dari home indicator / gesture bar.
test.each([
  ['home indicator iOS', 34],
  ['gesture bar Android', 24],
])('leaves room below the last chapter (%s)', async (_, insetBottom) => {
  const renderer = await renderDetail(62, undefined, undefined, {}, insetBottom);

  const list = renderer.root.findByType(FlatList);
  const style = StyleSheet.flatten(list.props.contentContainerStyle);
  expect(style?.paddingBottom).toBe(insetBottom + 32);
});

test('lists a person who both wrote and drew the manga once', async () => {
  const renderer = await renderDetail(62);

  await waitFor(() => expect(screenText(renderer)).toContain('Tsuchii, Zale'));
  expect(screenText(renderer)).not.toContain('Tsuchii, Tsuchii');
});

// Ikon status bar gelap; di atas cover yang gelap perlu alas terang.
test('puts a light fade behind the status bar, over the cover', async () => {
  const renderer = await renderDetail(62);

  const fade = renderer.root.find(
    (node) => typeof node.type === 'string' && node.props.testID === 'status-bar-fade',
  );
  expect(StyleSheet.flatten(fade.props.style).height).toBeGreaterThanOrEqual(62);
  expect(fade.props.pointerEvents).toBe('none');
});
