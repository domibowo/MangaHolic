/**
 * @format
 */
import { FlatList, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import BrowseScreen from '../src/screens/Browse';
import SearchScreen from '../src/screens/Search';
import Button from '../src/components/Button';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const rawManga = (n: number) => ({
  id: `m${n}`,
  type: 'manga',
  attributes: {
    title: { en: `Manga ${n}` },
    altTitles: [],
    description: {},
    status: 'ongoing',
    tags: [],
  },
  relationships: [],
});

/** Meniru `GET /manga`: halaman menurut `offset`/`limit`, plus `total`. */
function catalog(total: number, { failOffsets = new Set<number>() } = {}) {
  const requests = fakeProxy((url) => {
    if (url.pathname.endsWith('/manga/tag')) {
      return {
        body: {
          data: [{ id: 't1', type: 'tag', attributes: { name: { en: 'Action' }, group: 'genre' } }],
        },
      };
    }
    const offset = Number(url.searchParams.get('offset'));
    const limit = Number(url.searchParams.get('limit'));
    if (failOffsets.has(offset)) {
      return { status: 500, body: { errors: [{ detail: 'boom' }] } };
    }
    const count = Math.max(0, Math.min(limit, total - offset));
    const data = Array.from({ length: count }, (_, i) => rawManga(offset + i + 1));
    return { body: { data, total } };
  });
  const offsets = () =>
    requests
      // Request milik rak Browse bukan bagian grid "All manga".
      .filter(
        (url) =>
          url.pathname.endsWith('/manga') &&
          !url.searchParams.has('ids[]') &&
          !url.searchParams.has('order[followedCount]'),
      )
      .map((url) => Number(url.searchParams.get('offset')));
  return { offsets, failOffsets };
}

async function renderScreen(Screen: typeof BrowseScreen | typeof SearchScreen) {
  const props: any = { navigation: { navigate: jest.fn() }, route: { params: undefined } };
  return renderWithStore(<Screen {...(props as any)} />, createTestStore());
}

/** Judul yang diserahkan ke list (termasuk baris yang belum dirender FlatList). */
function listedTitles(renderer: ReactTestRenderer.ReactTestRenderer): string[] {
  return renderer.root
    .findByType(FlatList)
    .props.data!.flatMap((entry: any) => (entry.type === 'row' ? entry.row.items : []))
    .map((manga: any) => manga.title);
}

async function reachEnd(renderer: ReactTestRenderer.ReactTestRenderer) {
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(FlatList).props.onEndReached?.({ distanceFromEnd: 0 });
  });
}

const idle = () =>
  ReactTestRenderer.act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

test('loads the next page on reaching the end, until there are no more results', async () => {
  const { offsets } = catalog(45);
  const renderer = await renderScreen(BrowseScreen);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(20));

  await reachEnd(renderer);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(40));
  await reachEnd(renderer);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(45));
  await reachEnd(renderer);
  await idle();

  expect(offsets()).toEqual([0, 20, 40]);
  expect(listedTitles(renderer)[44]).toBe('Manga 45');
});

test('keeps the loaded manga when a later page fails, and retries only when asked', async () => {
  const { offsets, failOffsets } = catalog(45, { failOffsets: new Set([20]) });
  const renderer = await renderScreen(BrowseScreen);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(20));

  await reachEnd(renderer);
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load more."));
  await reachEnd(renderer);
  await idle();

  expect(listedTitles(renderer)).toHaveLength(20);
  expect(offsets()).toEqual([0, 20]);

  failOffsets.clear();
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(Button).props.onPress!({} as any);
  });
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(40));
});

test('starts again from the first page and the top when the genre changes', async () => {
  const { offsets } = catalog(45);
  const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset');
  const renderer = await renderScreen(BrowseScreen);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(20));
  await reachEnd(renderer);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(40));
  await idle();
  scrollToOffset.mockClear();

  // Buka dropdown, centang, terapkan.
  for (const label of ['Filter by genre', 'Action', 'Apply']) {
    await ReactTestRenderer.act(async () => {
      renderer.root
        .findAll(
          (node) =>
            typeof node.props.onPress === 'function' &&
            (node.props.accessibilityLabel === label || node.props.label === label),
        )[0]
        .props.onPress();
    });
  }

  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(20));
  expect(offsets()).toEqual([0, 20, 0]);
  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
});

// Memuat ulang semua halaman yang sudah di-scroll = banyak request untuk satu tarikan.
test('starts again from the first page only when pulled down', async () => {
  const { offsets } = catalog(45);
  const renderer = await renderScreen(BrowseScreen);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(20));
  await reachEnd(renderer);
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(40));
  await idle();

  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(FlatList).props.refreshControl.props.onRefresh();
  });
  await idle();

  expect(offsets()).toEqual([0, 20, 0]);
  expect(listedTitles(renderer)).toHaveLength(20);
});

test('paginates search results too', async () => {
  const { offsets } = catalog(30);
  const renderer = await renderScreen(SearchScreen);

  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(TextInput).props.onChangeText!('manga');
    await new Promise<void>((resolve) => setTimeout(resolve, 450));
  });
  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(20));
  await reachEnd(renderer);

  await waitFor(() => expect(listedTitles(renderer)).toHaveLength(30));
  expect(offsets()).toEqual([0, 20]);
});
