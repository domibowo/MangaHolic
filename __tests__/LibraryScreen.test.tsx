/**
 * @format
 */
import ReactTestRenderer from 'react-test-renderer';

import LibraryScreen from '../src/screens/Library';
import FilterDropdown from '../src/components/FilterDropdown';
import MangaCard from '../src/components/MangaCard';
import { removeBookmark } from '../src/store/librarySlice';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Meniru `GET /manga?ids[]=`: hasil TIDAK mengikuti urutan ids yang diminta. */
function mangaListReply(url: URL) {
  const data = url.searchParams
    .getAll('ids[]')
    .sort()
    .map((id) => ({
      id,
      type: 'manga',
      attributes: {
        title: { en: `Manga ${Number(id.slice(-12))}` },
        altTitles: [],
        description: {},
        status: 'ongoing',
        tags: [],
      },
      relationships: [],
    }));
  return { body: { data } };
}

async function renderLibrary(bookmarkedIds: string[]) {
  const store = createTestStore(bookmarkedIds);
  const navigation = { navigate: jest.fn() };
  const props: any = { navigation, route: { params: undefined } };
  const renderer = await renderWithStore(<LibraryScreen {...props} />, store);
  return { renderer, store, navigation };
}

const titles = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  renderer.root.findAllByType(MangaCard).map((card) => card.props.manga.title);

test('lists bookmarked manga, newest bookmark first, and opens the detail on press', async () => {
  fakeProxy(mangaListReply);

  const { renderer, navigation } = await renderLibrary([uuid(1), uuid(2), uuid(3)]);

  await waitFor(() => expect(titles(renderer)).toEqual(['Manga 3', 'Manga 2', 'Manga 1']));
  ReactTestRenderer.act(() => renderer.root.findAllByType(MangaCard)[0].props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('MangaDetail', { mangaId: uuid(3) });
});

test('shows the empty state without calling the API when nothing is bookmarked', async () => {
  const requests = fakeProxy(mangaListReply);

  const { renderer } = await renderLibrary([]);

  await waitFor(() => expect(screenText(renderer)).toContain('No bookmarked manga yet'));
  expect(requests).toHaveLength(0);
});

test('removes a manga from the list as soon as its bookmark is removed', async () => {
  fakeProxy(mangaListReply);
  const { renderer, store } = await renderLibrary([uuid(1), uuid(2)]);
  await waitFor(() => expect(titles(renderer)).toHaveLength(2));

  ReactTestRenderer.act(() => {
    store.dispatch(removeBookmark(uuid(2)));
  });
  expect(titles(renderer)).toEqual(['Manga 1']);

  ReactTestRenderer.act(() => {
    store.dispatch(removeBookmark(uuid(1)));
  });
  expect(titles(renderer)).toEqual([]);
  await waitFor(() => expect(screenText(renderer)).toContain('No bookmarked manga yet'));
});

test('ignores stored ids that are not MangaDex ids, which would fail the whole request', async () => {
  const requests = fakeProxy(mangaListReply);

  const { renderer } = await renderLibrary(['dummy-manga', uuid(1)]);

  await waitFor(() => expect(titles(renderer)).toEqual(['Manga 1']));
  expect(requests[0].searchParams.getAll('ids[]')).toEqual([uuid(1)]);
});

test('loads more than 100 bookmarks in batches, MangaDex accepts at most 100 per request', async () => {
  const requests = fakeProxy(mangaListReply);
  const ids = Array.from({ length: 101 }, (_, i) => uuid(i + 1));

  await renderLibrary(ids);

  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests.map((url) => url.searchParams.getAll('ids[]').length)).toEqual([100, 1]);
});

test('offers a retry when loading fails', async () => {
  fakeProxy(() => ({ status: 500, body: { errors: [{ detail: 'boom' }] } }));

  const { renderer } = await renderLibrary([uuid(1)]);

  await waitFor(() => expect(screenText(renderer)).toContain('Try again'));
});

test('lets the reader choose the theme', async () => {
  fakeProxy(mangaListReply);
  const { renderer, store } = await renderLibrary([]);
  const dropdown = () => renderer.root.findByType(FilterDropdown);

  expect(store.getState().settings.theme).toBe('system');
  expect(dropdown().props.selectedIds).toEqual(['system']);
  expect(dropdown().props.options.map((option: { label: string }) => option.label)).toEqual([
    'System',
    'Light',
    'Dark',
  ]);

  ReactTestRenderer.act(() => dropdown().props.onApply(['dark']));

  expect(store.getState().settings.theme).toBe('dark');
  expect(dropdown().props.selectedIds).toEqual(['dark']);
});
