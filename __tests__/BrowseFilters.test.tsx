/**
 * @format
 */
import { FlatList } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import BrowseScreen from '../src/screens/Browse';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const rawManga = {
  id: 'm1',
  type: 'manga',
  attributes: {
    title: { en: 'Manga 1' },
    altTitles: [],
    description: {},
    status: 'ongoing',
    tags: [],
  },
  relationships: [],
};

async function openBrowse({ noResultsWithStatus = false } = {}) {
  const requests = fakeProxy((url) => {
    if (url.pathname.endsWith('/manga/tag')) {
      return {
        body: {
          data: [{ id: 't-action', type: 'tag', attributes: { name: { en: 'Action' }, group: 'genre' } }],
        },
      };
    }
    const empty = noResultsWithStatus && url.searchParams.has('status[]');
    return { body: { data: empty ? [] : [rawManga], total: empty ? 0 : 1 } };
  });
  const props: any = { navigation: { navigate: jest.fn() }, route: { params: undefined } };
  const renderer = await renderWithStore(<BrowseScreen {...props} />, createTestStore());
  await waitFor(() => expect(screenText(renderer)).toContain('Manga'));

  // Request milik rak (ids, atau urut followedCount) bukan bagian grid "All manga".
  const searches = () =>
    requests.filter(
      (url) =>
        url.pathname.endsWith('/manga') &&
        !url.searchParams.has('ids[]') &&
        !url.searchParams.has('order[followedCount]'),
    );
  return { renderer, searches, lastSearch: () => searches()[searches().length - 1].searchParams };
}

type Renderer = ReactTestRenderer.ReactTestRenderer;

const pressables = (renderer: Renderer, match: (props: any) => boolean) =>
  renderer.root.findAll((node) => typeof node.props.onPress === 'function' && match(node.props));

const byLabel = (renderer: Renderer, label: string) =>
  pressables(renderer, (props) => props.accessibilityLabel === label || props.label === label)[0];

/** Nama pilihan di dropdown yang terbuka -> tercentang atau tidak. */
const options = (renderer: Renderer, role: 'checkbox' | 'radio') =>
  Object.fromEntries(
    pressables(renderer, (props) => props.accessibilityRole === role).map((node) => [
      node.props.accessibilityLabel,
      node.props.accessibilityState.checked,
    ]),
  );

async function press(renderer: Renderer, ...labels: string[]) {
  for (const label of labels) {
    await ReactTestRenderer.act(async () => {
      byLabel(renderer, label).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 20));
    });
  }
}

test('filters by any of the checked statuses once Apply is pressed', async () => {
  const { renderer, searches, lastSearch } = await openBrowse();
  expect(lastSearch().getAll('status[]')).toEqual([]);

  await press(renderer, 'Filter by status');
  expect(options(renderer, 'checkbox')).toEqual({
    Ongoing: false,
    Completed: false,
    Hiatus: false,
    Cancelled: false,
  });
  await press(renderer, 'Hiatus', 'Completed');
  expect(searches()).toHaveLength(1);
  await press(renderer, 'Apply');

  await waitFor(() => expect(lastSearch().getAll('status[]')).toEqual(['completed', 'hiatus']));
  expect(screenText(renderer)).toContain('Status (2)');
});

test('sorts by rating until another order is picked, without an Apply step', async () => {
  const { renderer, lastSearch } = await openBrowse();
  expect(lastSearch().get('order[rating]')).toBe('desc');
  expect(screenText(renderer)).toContain('Top rated');
  const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset');

  await press(renderer, 'Sort by');
  expect(options(renderer, 'radio')).toEqual({
    Popular: false,
    'Top rated': true,
    Updated: false,
    Newest: false,
  });
  await press(renderer, 'Newest');

  expect(options(renderer, 'radio')).toEqual({});
  await waitFor(() => expect(lastSearch().get('order[createdAt]')).toBe('desc'));
  expect(lastSearch().has('order[rating]')).toBe(false);
  expect(screenText(renderer)).toContain('Newest');
  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
});

// Tanpa ini sebagian besar judul "Newest" tidak punya chapter Inggris sama sekali.
test.each([
  ['Updated', 'order[latestUploadedChapter]'],
  ['Newest', 'order[createdAt]'],
])('only shows manga readable in English when sorting by %s', async (label, orderKey) => {
  const { renderer, lastSearch } = await openBrowse();
  expect(lastSearch().has('availableTranslatedLanguage[]')).toBe(false);

  await press(renderer, 'Sort by', label);

  await waitFor(() => expect(lastSearch().get(orderKey)).toBe('desc'));
  expect(lastSearch().getAll('availableTranslatedLanguage[]')).toEqual(['en']);
});

test('applies genre, status and order together, and says when nothing matches', async () => {
  const { renderer, lastSearch } = await openBrowse({ noResultsWithStatus: true });

  await press(renderer, 'Sort by', 'Newest');
  await press(renderer, 'Filter by genre', 'Action', 'Apply');
  await press(renderer, 'Filter by status', 'Ongoing', 'Apply');

  await waitFor(() =>
    expect(screenText(renderer)).toContain('No manga matches these filters.'),
  );
  expect(lastSearch().getAll('includedTags[]')).toEqual(['t-action']);
  expect(lastSearch().getAll('status[]')).toEqual(['ongoing']);
  expect(lastSearch().get('order[createdAt]')).toBe('desc');
});
