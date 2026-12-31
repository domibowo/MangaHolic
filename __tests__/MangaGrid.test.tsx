/**
 * @format
 */
import { FlatList } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import BrowseScreen from '../src/screens/Browse';
import SearchScreen from '../src/screens/Search';
import { MANGADEX_PROXY_BASE_URL } from '../src/api/config';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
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
  relationships: [{ id: 'a1', type: 'cover_art', attributes: { fileName: 'cover.jpg' } }],
};

async function renderScreen(Screen: typeof BrowseScreen | typeof SearchScreen) {
  fakeProxy((url) => ({
    body: url.pathname.endsWith('/manga/tag') ? { data: [] } : { data: [rawManga], total: 1 },
  }));
  const props: any = { navigation: { navigate: jest.fn() }, route: { params: undefined } };
  return renderWithStore(<Screen {...(props as any)} />, createTestStore());
}

test('loads the 512px thumbnail in the grid, not the original cover upload', async () => {
  const renderer = await renderScreen(BrowseScreen);
  const coverUrls = () => [
    ...new Set(
      renderer.root
        .findAll((node) => typeof node.props.source?.uri === 'string')
        .map((node) => node.props.source.uri),
    ),
  ];

  await waitFor(() =>
    expect(coverUrls()).toEqual([`${MANGADEX_PROXY_BASE_URL}/covers/m1/cover.jpg.512.jpg`]),
  );
});

test('lets a tap on a result through while the keyboard is open', async () => {
  const renderer = await renderScreen(SearchScreen);

  expect(renderer.root.findByType(FlatList).props.keyboardShouldPersistTaps).toBe('handled');
});

async function renderScrollableGrid() {
  const renderer = await renderScreen(BrowseScreen);
  const list = () => renderer.root.findByType(FlatList);
  const button = () =>
    renderer.root.findAll((node) => node.props.accessibilityLabel === 'Scroll to top')[0];
  const scrollTo = (y: number) =>
    ReactTestRenderer.act(() => {
      list().props.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } });
    });
  await ReactTestRenderer.act(async () => {
    list().props.onLayout({ nativeEvent: { layout: { height: 700 } } });
  });
  return { button, scrollTo };
}

test('offers scroll to top only after scrolling past one screen', async () => {
  const { button, scrollTo } = await renderScrollableGrid();
  expect(button()).toBeUndefined();

  scrollTo(400);
  expect(button()).toBeUndefined();

  scrollTo(1200);
  expect(button()).toBeDefined();

  scrollTo(0);
  expect(button()).toBeUndefined();
});

test('scroll to top goes back to the very first item', async () => {
  const scrollToOffset = jest.spyOn(FlatList.prototype, 'scrollToOffset');
  const { button, scrollTo } = await renderScrollableGrid();
  scrollTo(1200);

  ReactTestRenderer.act(() => {
    button().props.onPress();
  });

  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
});
