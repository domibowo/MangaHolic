/**
 * @format
 */
import { Dimensions, Modal } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import BrowseScreen from '../src/screens/Browse';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const rawTag = (id: string, name: string, group = 'genre') => ({
  id,
  type: 'tag',
  attributes: { name: { en: name }, group },
});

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

async function openBrowse({ noMatchAbove = Infinity } = {}) {
  const requests = fakeProxy((url) => {
    if (url.pathname.endsWith('/manga/tag')) {
      return {
        body: {
          data: [
            rawTag('t-romance', 'Romance'),
            rawTag('t-magic', 'Magic', 'theme'),
            rawTag('t-action', 'Action'),
          ],
        },
      };
    }
    const found = url.searchParams.getAll('includedTags[]').length <= noMatchAbove;
    return { body: { data: found ? [rawManga] : [], total: found ? 1 : 0 } };
  });
  const props: any = { navigation: { navigate: jest.fn() }, route: { params: undefined } };
  const renderer = await renderWithStore(<BrowseScreen {...props} />, createTestStore());
  await waitFor(() => expect(trigger(renderer).props.disabled).toBeFalsy());

  /** `includedTags[]` dari tiap request `/manga` setelah yang pertama. */
  const filters = () =>
    requests
      // Request milik rak Browse bukan bagian grid "All manga".
      .filter(
        (url) =>
          url.pathname.endsWith('/manga') &&
          !url.searchParams.has('ids[]') &&
          !url.searchParams.has('order[followedCount]'),
      )
      .slice(1)
      .map((url) => url.searchParams.getAll('includedTags[]'));

  return { renderer, requests, filters };
}

type Renderer = ReactTestRenderer.ReactTestRenderer;

const pressables = (renderer: Renderer, match: (props: any) => boolean) =>
  renderer.root.findAll((node) => typeof node.props.onPress === 'function' && match(node.props));

const byLabel = (renderer: Renderer, label: string) =>
  pressables(renderer, (props) => props.accessibilityLabel === label || props.label === label)[0];

const trigger = (renderer: Renderer) => byLabel(renderer, 'Filter by genre');

/** Nama genre -> tercentang atau tidak, menurut urutan tampil. */
const checkboxes = (renderer: Renderer) =>
  Object.fromEntries(
    pressables(renderer, (props) => props.accessibilityRole === 'checkbox').map((node) => [
      node.props.accessibilityLabel,
      node.props.accessibilityState.checked,
    ]),
  );

async function press(renderer: Renderer, label: string) {
  await ReactTestRenderer.act(async () => {
    byLabel(renderer, label).props.onPress();
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
  });
}

test('keeps the genres in a closed dropdown, listed A to Z', async () => {
  const { renderer } = await openBrowse();
  expect(checkboxes(renderer)).toEqual({});
  expect(screenText(renderer)).not.toContain('Romance');

  await press(renderer, 'Filter by genre');

  expect(Object.keys(checkboxes(renderer))).toEqual(['Action', 'Romance']);
});

test('filters by every checked genre, only once Apply is pressed', async () => {
  const { renderer, requests, filters } = await openBrowse();

  await press(renderer, 'Filter by genre');
  await press(renderer, 'Romance');
  await press(renderer, 'Action');
  expect(checkboxes(renderer)).toEqual({ Action: true, Romance: true });
  expect(filters()).toEqual([]);

  await press(renderer, 'Apply');

  await waitFor(() => expect(filters()).toEqual([['t-action', 't-romance']]));
  // Bawaan MangaDex: manga harus punya semua tag.
  expect(requests.some((url) => url.searchParams.has('includedTagsMode'))).toBe(false);
  expect(checkboxes(renderer)).toEqual({});
  expect(screenText(renderer)).toContain('Genre (2)');
});

test('throws away unapplied ticks when the dropdown is dismissed', async () => {
  const { renderer, filters } = await openBrowse();

  await press(renderer, 'Filter by genre');
  await press(renderer, 'Action');
  await press(renderer, 'Close genre filter');
  expect(checkboxes(renderer)).toEqual({});

  await press(renderer, 'Filter by genre');
  expect(checkboxes(renderer)).toEqual({ Action: false, Romance: false });

  // Tombol back Android.
  await press(renderer, 'Action');
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(Modal).props.onRequestClose!({} as any);
  });
  expect(checkboxes(renderer)).toEqual({});
  expect(filters()).toEqual([]);
  expect(screenText(renderer)).not.toContain('Genre (');
});

test('shows the applied genres again and lets them be cleared', async () => {
  const { renderer } = await openBrowse();
  await press(renderer, 'Filter by genre');
  await press(renderer, 'Action');
  await press(renderer, 'Apply');

  await press(renderer, 'Filter by genre');
  expect(checkboxes(renderer)).toEqual({ Action: true, Romance: false });
  await press(renderer, 'Clear');
  expect(checkboxes(renderer)).toEqual({ Action: false, Romance: false });
  await press(renderer, 'Apply');

  expect(screenText(renderer)).not.toContain('Genre (');
});

test('says so when no manga has all of the checked genres', async () => {
  const { renderer } = await openBrowse({ noMatchAbove: 1 });

  await press(renderer, 'Filter by genre');
  await press(renderer, 'Action');
  await press(renderer, 'Romance');
  await press(renderer, 'Apply');

  await waitFor(() =>
    expect(screenText(renderer)).toContain('No manga has all of these genres.'),
  );
});

// `measureInWindow` mengabaikan geseran header sticky, jadi posisi diambil dari
// sentuhan: letak sentuhan di layar dikurangi letaknya di dalam tombol.
test('opens right under the button wherever it currently sits on screen', async () => {
  const { renderer } = await openBrowse();
  const panelTop = () =>
    renderer.root.findAllByProps({ testID: 'genre-panel-space' })[0].props.style.top;
  const tapAt = (pageY: number, locationY: number) =>
    ReactTestRenderer.act(async () => {
      trigger(renderer).props.onPress({ nativeEvent: { pageY, locationY } });
    });

  await tapAt(90, 20);
  expect(panelTop()).toBe(90 - 20 + 36 + 4);

  await press(renderer, 'Close genre filter');
  await tapAt(280, 8);
  expect(panelTop()).toBe(280 - 8 + 36 + 4);
});

// Di Browse tombolnya berada di bawah dua rak, sering dekat dasar layar.
test('opens above the button when the button sits low on the screen', async () => {
  const { renderer } = await openBrowse();
  const { height } = Dimensions.get('window');
  const buttonTop = height - 60;

  await ReactTestRenderer.act(async () => {
    trigger(renderer).props.onPress({ nativeEvent: { pageY: buttonTop + 10, locationY: 10 } });
  });

  // Ruang di atas tombol, dengan panel menempel ke dasar ruang itu.
  const space = renderer.root.findAllByProps({ testID: 'genre-panel-space' })[0].props.style;
  expect(space).toEqual({ height: buttonTop - 4 });
  const panel = renderer.root.findAllByProps({ testID: 'genre-panel' })[0].props.style;
  expect(panel).toEqual({ maxHeight: buttonTop - 4 - 48 });
});
