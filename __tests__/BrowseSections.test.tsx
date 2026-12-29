/**
 * @format
 */
import { FlatList } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import BrowseScreen from '../src/screens/Browse';
import { formatTimeAgo } from '../src/utils/time';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const rawManga = (id: string, title: string) => ({
  id,
  type: 'manga',
  attributes: {
    title: { en: title },
    altTitles: [],
    description: {},
    status: 'ongoing',
    tags: [],
  },
  relationships: [{ id: `c-${id}`, type: 'cover_art', attributes: { fileName: 'cover.jpg' } }],
});

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

const rawChapter = (id: string, mangaId: string, chapter: string | null, readableAt: string) => ({
  id,
  type: 'chapter',
  attributes: { chapter, readableAt },
  relationships: [
    { id: 'g1', type: 'scanlation_group' },
    { id: mangaId, type: 'manga' },
  ],
});

const FEED = [
  rawChapter('ch3', 'm-b', '5', hoursAgo(2)),
  rawChapter('ch2', 'm-b', '4', hoursAgo(3)),
  rawChapter('ch1', 'm-a', null, hoursAgo(72)),
];

const POPULAR = Array.from({ length: 12 }, (_, i) => rawManga(`p${i + 1}`, `Hit ${i + 1}`));

async function openBrowse({ failFeed = false } = {}) {
  const state = {
    failFeed,
    offline: false,
    feed: FEED,
    holdCovers: undefined as Promise<void> | undefined,
  };
  const requests = fakeProxy((url) => {
    const params = url.searchParams;
    if (state.offline) {
      return { status: 500, body: { errors: [{ detail: 'offline' }] } };
    }
    if (url.pathname.endsWith('/manga/tag')) {
      return { body: { data: [] } };
    }
    if (url.pathname.endsWith('/chapter')) {
      return state.failFeed
        ? { status: 500, body: { errors: [{ detail: 'boom' }] } }
        : { body: { data: state.feed } };
    }
    if (params.has('ids[]')) {
      // Urutan balasan MangaDex tidak mengikuti urutan `ids`.
      const found = [
        rawManga('m-a', 'Alpha'),
        rawManga('m-b', 'Beta'),
        rawManga('m-c', 'Gamma'),
      ].filter((manga) => params.getAll('ids[]').includes(manga.id));
      const reply = { body: { data: found } };
      return state.holdCovers ? state.holdCovers.then(() => reply) : reply;
    }
    if (params.has('order[followedCount]')) {
      return { body: { data: POPULAR, total: POPULAR.length } };
    }
    return { body: { data: [rawManga('g1', 'Grid One')], total: 1 } };
  });
  const navigate = jest.fn();
  const props: any = { navigation: { navigate }, route: { params: undefined } };
  const renderer = await renderWithStore(<BrowseScreen {...props} />, createTestStore());
  await waitFor(() => expect(screenText(renderer)).toContain('Grid One'));
  return { renderer, requests, navigate, state };
}

type Renderer = ReactTestRenderer.ReactTestRenderer;

/** Label kartu di dalam satu rak, menurut urutan tampil. */
const cards = (renderer: Renderer, shelf: string) => [
  ...new Set(
    renderer.root
      .findAllByProps({ testID: shelf })[0]
      .findAll(
        (node) =>
          typeof node.props.onPress === 'function' &&
          typeof node.props.accessibilityLabel === 'string',
      )
      .map((node) => node.props.accessibilityLabel as string),
  ),
];

async function press(renderer: Renderer, label: string) {
  await ReactTestRenderer.act(async () => {
    renderer.root
      .findAll(
        (node) =>
          typeof node.props.onPress === 'function' &&
          (node.props.accessibilityLabel === label || node.props.label === label),
      )[0]
      .props.onPress();
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
  });
}

test('lists the latest English chapters, one card per manga, newest first', async () => {
  const { renderer, requests, navigate } = await openBrowse();

  await waitFor(() =>
    expect(cards(renderer, 'new-chapters-shelf')).toEqual([
      'Beta, Ch. 5 · 2h ago',
      'Alpha, Oneshot · 3d ago',
    ]),
  );
  const feed = requests.find((url) => url.pathname.endsWith('/chapter'))!.searchParams;
  expect(feed.getAll('translatedLanguage[]')).toEqual(['en']);
  expect(feed.get('order[readableAt]')).toBe('desc');
  // Tanpa ini chapter terjadwal (belum bisa dibaca) ikut di urutan teratas.
  expect(feed.get('includeFutureUpdates')).toBe('0');

  await press(renderer, 'Beta, Ch. 5 · 2h ago');
  expect(navigate).toHaveBeenCalledWith('MangaDetail', { mangaId: 'm-b' });
});

test('ranks the ten most followed manga', async () => {
  const { renderer, navigate } = await openBrowse();

  await waitFor(() => expect(cards(renderer, 'popular-shelf')).toHaveLength(10));
  expect(cards(renderer, 'popular-shelf')[0]).toBe('Number 1, Hit 1');
  expect(cards(renderer, 'popular-shelf')[9]).toBe('Number 10, Hit 10');

  await press(renderer, 'Number 2, Hit 2');
  expect(navigate).toHaveBeenCalledWith('MangaDetail', { mangaId: 'p2' });
});

test('starts All manga from Top rated and filters only that section', async () => {
  const { renderer, requests } = await openBrowse();
  await waitFor(() => expect(cards(renderer, 'popular-shelf')).toHaveLength(10));
  const headings = screenText(renderer);
  expect(headings.indexOf('New chapters')).toBeLessThan(headings.indexOf('Most popular'));
  expect(headings.indexOf('Most popular')).toBeLessThan(headings.indexOf('All manga'));
  const grid = () =>
    requests.filter(
      (url) => url.searchParams.has('order[rating]') && url.pathname.endsWith('/manga'),
    );
  expect(grid()).toHaveLength(1);
  const before = requests.length;

  await press(renderer, 'Filter by status');
  await press(renderer, 'Hiatus');
  await press(renderer, 'Apply');

  await waitFor(() => expect(grid()).toHaveLength(2));
  expect(requests).toHaveLength(before + 1);
  expect(cards(renderer, 'popular-shelf')).toHaveLength(10);
});

test('keeps the rest of the screen when the chapter feed fails, and retries', async () => {
  const { renderer, state } = await openBrowse({ failFeed: true });
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load this list."));
  expect(screenText(renderer)).toContain('Grid One');

  state.failFeed = false;
  await press(renderer, 'Try again');

  await waitFor(() => expect(cards(renderer, 'new-chapters-shelf')).toHaveLength(2));
});

// Kalau kembali ke paling atas, hasil filter tertutup dua rak di atasnya.
test('lands on the filter bar, not the top, after the order changes', async () => {
  const { renderer } = await openBrowse();
  await ReactTestRenderer.act(async () => {
    renderer.root
      .findAllByProps({ testID: 'grid-header' })[0]
      .props.onLayout({ nativeEvent: { layout: { height: 480 } } });
  });
  const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset');

  await press(renderer, 'Sort by');
  await press(renderer, 'Newest');

  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 480, animated: false });
});

test.each([
  [20_000, 'just now'],
  [5 * 60_000, '5m ago'],
  [3 * 3600_000, '3h ago'],
  [50 * 3600_000, '2d ago'],
])('describes something %i ms old as "%s"', (age, expected) => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  expect(formatTimeAgo(new Date(now - age).toISOString(), now)).toBe(expected);
});

const refreshControl = (renderer: Renderer) =>
  renderer.root.findByType(FlatList).props.refreshControl.props;

async function pull(renderer: Renderer) {
  await ReactTestRenderer.act(async () => {
    refreshControl(renderer).onRefresh();
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
  });
}

test('reloads all three sections when pulled down', async () => {
  const { renderer, requests } = await openBrowse();
  await waitFor(() => expect(cards(renderer, 'new-chapters-shelf')).toHaveLength(2));
  const count = (match: (params: URLSearchParams, path: string) => boolean) =>
    requests.filter((url) => match(url.searchParams, url.pathname)).length;
  const counts = () => ({
    chapters: count((_, path) => path.endsWith('/chapter')),
    popular: count((params) => params.has('order[followedCount]')),
    all: count((params) => params.has('order[rating]')),
  });
  expect(counts()).toEqual({ chapters: 1, popular: 1, all: 1 });

  await pull(renderer);

  await waitFor(() => expect(refreshControl(renderer).refreshing).toBe(false));
  expect(counts()).toEqual({ chapters: 2, popular: 2, all: 2 });
});

test('keeps what is on screen when a refresh fails', async () => {
  const { renderer, state } = await openBrowse();
  await waitFor(() => expect(cards(renderer, 'new-chapters-shelf')).toHaveLength(2));

  state.offline = true;
  await pull(renderer);
  await waitFor(() => expect(refreshControl(renderer).refreshing).toBe(false));

  expect(cards(renderer, 'new-chapters-shelf')).toHaveLength(2);
  expect(cards(renderer, 'popular-shelf')).toHaveLength(10);
  expect(screenText(renderer)).toContain('Grid One');
  expect(screenText(renderer)).not.toContain("Couldn't load this list.");
  expect(screenText(renderer)).not.toContain("Couldn't load more.");
});

// Chapter baru bisa berasal dari manga yang cover-nya belum pernah diambil.
test('never claims the shelf is empty while the covers of new manga load', async () => {
  const { renderer, state } = await openBrowse();
  await waitFor(() => expect(cards(renderer, 'new-chapters-shelf')).toHaveLength(2));

  let release!: () => void;
  state.feed = [rawChapter('ch9', 'm-c', '1', hoursAgo(1))];
  state.holdCovers = new Promise<void>((resolve) => {
    release = resolve;
  });
  await pull(renderer);
  await ReactTestRenderer.act(
    () => new Promise<void>((resolve) => setTimeout(resolve, 50)),
  );
  expect(screenText(renderer)).not.toContain('Nothing here yet.');
  expect(refreshControl(renderer).refreshing).toBe(false);

  await ReactTestRenderer.act(async () => release());
  await waitFor(() =>
    expect(cards(renderer, 'new-chapters-shelf')).toEqual(['Gamma, Ch. 1 · 1h ago']),
  );
});
