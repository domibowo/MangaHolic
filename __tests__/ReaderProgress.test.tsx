/**
 * @format
 */
import { FlatList, Image } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import ReaderScreen from '../src/screens/Reader';
import Button from '../src/components/Button';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const chapter = (id: string, externalUrl: string | null) => ({
  data: {
    id,
    type: 'chapter',
    relationships: [],
    attributes: {
      chapter: id.slice(1),
      title: null,
      translatedLanguage: 'en',
      publishAt: '2026-01-01T00:00:00+00:00',
      externalUrl,
      pages: 3,
    },
  },
});

/** Volume 1 berisi chapter 1-2, chapter 3-4 belum punya volume. */
const aggregate = (unavailable: string[] = []) => {
  const volume = (name: string, numbers: string[]) => ({
    volume: name,
    count: numbers.length,
    chapters: Object.fromEntries(
      numbers.map((n) => [
        n,
        {
          chapter: n,
          id: `c${n}`,
          others: [],
          count: 1,
          isUnavailable: unavailable.includes(`c${n}`),
        },
      ]),
    ),
  });
  return { volumes: { none: volume('none', ['3', '4']), '1': volume('1', ['1', '2']) } };
};

const atHome = (server: string) => ({
  baseUrl: server,
  chapter: { hash: 'h', data: ['1.png', '2.png', '3.png'], dataSaver: [] },
});

interface Options {
  externalUrl?: string;
  unavailable?: string[];
  /** Status jawaban `/at-home` per request; yang terakhir dipakai terus. */
  atHomeStatus?: number[];
  mode?: 'scroll';
  /** Proxy men-cache `/at-home`, jadi permintaan ulang bisa dapat server sama. */
  sameServer?: boolean;
}

async function openReader(
  chapterId: string,
  { externalUrl, unavailable, atHomeStatus = [200], mode, sameServer }: Options = {},
  lastRead?: Record<string, { chapterId: string; page: number }>,
) {
  let atHomeCalls = 0;
  const requests = fakeProxy((url) => {
    if (url.pathname.endsWith('/aggregate')) {
      return { body: aggregate(unavailable) };
    }
    if (url.pathname.startsWith('/at-home/')) {
      const status = atHomeStatus[Math.min(atHomeCalls, atHomeStatus.length - 1)];
      atHomeCalls += 1;
      return { status, body: atHome(`https://server${sameServer ? 1 : atHomeCalls}.test`) };
    }
    return { body: chapter(chapterId, externalUrl ?? null) };
  });
  const navigation = { goBack: jest.fn(), replace: jest.fn() };
  const props: any = { navigation, route: { params: { mangaId: 'm1', chapterId, mode } } };
  const store = createTestStore([], lastRead);
  const renderer = await renderWithStore(<ReaderScreen {...props} />, store);
  const atHomeRequests = () => requests.filter((url) => url.pathname.startsWith('/at-home/'));
  return { renderer, store, navigation, atHomeRequests };
}

type Renderer = ReactTestRenderer.ReactTestRenderer;

/** Tombol ber-`accessibilityLabel`, dicari lewat role (NativeWind membungkus Pressable). */
function button(renderer: Renderer, label: string) {
  return renderer.root.findAll(
    (node) =>
      node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === label,
  )[0];
}

async function press(renderer: Renderer, label: string) {
  await ReactTestRenderer.act(async () => {
    button(renderer, label).props.onPress();
  });
}

async function tryAgain(renderer: Renderer) {
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(Button).props.onPress!({} as any);
  });
}

async function showPage(renderer: Renderer, index: number) {
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(FlatList).props.onViewableItemsChanged!({
      viewableItems: [{ index } as any],
      changed: [],
    });
  });
}

const loaded = (renderer: Renderer) =>
  waitFor(() => expect(screenText(renderer)).toContain('/ 3'));

test('moves to the next and previous chapter in reading order, across volumes', async () => {
  const { renderer, navigation } = await openReader('c2');
  await loaded(renderer);
  await waitFor(() => expect(screenText(renderer)).toContain('Vol. 1 Ch. 2'));

  await press(renderer, 'Next chapter');
  expect(navigation.replace).toHaveBeenLastCalledWith('Reader', { mangaId: 'm1', chapterId: 'c3' });

  await press(renderer, 'Previous chapter');
  expect(navigation.replace).toHaveBeenLastCalledWith('Reader', { mangaId: 'm1', chapterId: 'c1' });
});

test.each([
  ['c4', 'Next chapter', 'Previous chapter'],
  ['c1', 'Previous chapter', 'Next chapter'],
])('at %s disables "%s" only', async (chapterId, disabled, enabled) => {
  const { renderer } = await openReader(chapterId);
  await loaded(renderer);
  await waitFor(() => expect(button(renderer, enabled).props.disabled).toBe(false));

  expect(button(renderer, disabled).props.disabled).toBe(true);
});

test('skips a chapter that is unavailable', async () => {
  const { renderer, navigation } = await openReader('c2', { unavailable: ['c3'] });
  await loaded(renderer);
  await waitFor(() => expect(button(renderer, 'Next chapter').props.disabled).toBe(false));

  await press(renderer, 'Next chapter');

  expect(navigation.replace).toHaveBeenCalledWith('Reader', { mangaId: 'm1', chapterId: 'c4' });
});

test('offers chapter navigation on an external chapter too', async () => {
  const { renderer, navigation } = await openReader('c2', {
    externalUrl: 'https://publisher.test/2',
  });
  await waitFor(() => expect(button(renderer, 'Next chapter')?.props.disabled).toBe(false));

  await press(renderer, 'Next chapter');

  expect(navigation.replace).toHaveBeenCalledWith('Reader', { mangaId: 'm1', chapterId: 'c3' });
});

test('remembers the page being read', async () => {
  const { renderer, store } = await openReader('c2');
  await loaded(renderer);

  await showPage(renderer, 2);

  expect(store.getState().library.lastRead).toEqual({ m1: { chapterId: 'c2', page: 2 } });
});

test('reopens a chapter on the page where it was left', async () => {
  const { renderer } = await openReader('c2', {}, { m1: { chapterId: 'c2', page: 1 } });
  await loaded(renderer);

  expect(screenText(renderer)).toContain('2 / 3');
  expect(renderer.root.findByType(FlatList).props.initialScrollIndex).toBe(1);
});

test('starts another chapter at its first page', async () => {
  const { renderer, store } = await openReader('c3', {}, { m1: { chapterId: 'c2', page: 2 } });
  await loaded(renderer);

  expect(screenText(renderer)).toContain('1 / 3');
  await waitFor(() =>
    expect(store.getState().library.lastRead).toEqual({ m1: { chapterId: 'c3', page: 0 } }),
  );
});

test('stays on the same page when switching reading mode', async () => {
  const { renderer } = await openReader('c2');
  await loaded(renderer);
  await showPage(renderer, 2);

  await press(renderer, 'Switch reading mode');

  const list = renderer.root.findByType(FlatList);
  expect(list.props.horizontal).toBeFalsy();
  expect(list.props.initialScrollIndex).toBe(2);
});

async function failFirstImage(renderer: Renderer) {
  await ReactTestRenderer.act(async () => {
    renderer.root.findAllByType(Image)[0].props.onError!({} as any);
  });
}

test('says when a page fails, and reloads it from a fresh server on retry', async () => {
  const { renderer, atHomeRequests } = await openReader('c2');
  await loaded(renderer);

  await failFirstImage(renderer);
  expect(screenText(renderer)).toContain("Couldn't load this page.");
  await tryAgain(renderer);

  await waitFor(() =>
    expect(renderer.root.findAllByType(Image)[0].props.source).toEqual({
      uri: 'https://server2.test/data/h/1.png',
    }),
  );
  expect(screenText(renderer)).not.toContain("Couldn't load this page.");
  expect(atHomeRequests()).toHaveLength(2);
});

test('retries every failed page with one tap, even on the same server', async () => {
  const { renderer } = await openReader('c2', { sameServer: true });
  await loaded(renderer);
  await ReactTestRenderer.act(async () => {
    const [first, second] = renderer.root.findAllByType(Image);
    first.props.onError!({} as any);
    second.props.onError!({} as any);
  });
  expect(renderer.root.findAllByType(Button)).toHaveLength(2);

  await ReactTestRenderer.act(async () => {
    renderer.root.findAllByType(Button)[0].props.onPress!({} as any);
  });

  await waitFor(() => expect(screenText(renderer)).not.toContain("Couldn't load this page."));
});

test('keeps the pages on screen when asking for a fresh server fails', async () => {
  const { renderer, atHomeRequests } = await openReader('c2', { atHomeStatus: [200, 500] });
  await loaded(renderer);

  await failFirstImage(renderer);
  await tryAgain(renderer);
  await waitFor(() => expect(atHomeRequests()).toHaveLength(2));
  await ReactTestRenderer.act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));

  expect(screenText(renderer)).toContain('1 / 3');
});

test('offers a retry when the chapter cannot be loaded', async () => {
  const { renderer } = await openReader('c2', { atHomeStatus: [500, 200] });
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load the chapter pages."));

  await ReactTestRenderer.act(async () => {
    renderer.root
      .findAllByType(Button)
      .find((b) => b.props.label === 'Try again')!
      .props.onPress!({} as any);
  });

  await waitFor(() => expect(screenText(renderer)).toContain('1 / 3'));
});

test('keeps scroll mode when moving to another chapter', async () => {
  const { renderer, navigation } = await openReader('c2');
  await loaded(renderer);
  await waitFor(() => expect(button(renderer, 'Next chapter').props.disabled).toBe(false));

  await press(renderer, 'Switch reading mode');
  await press(renderer, 'Next chapter');

  expect(navigation.replace).toHaveBeenCalledWith('Reader', {
    mangaId: 'm1',
    chapterId: 'c3',
    mode: 'scroll',
  });
});

test('opens in the reading mode it was given', async () => {
  const { renderer } = await openReader('c2', { mode: 'scroll' });
  await loaded(renderer);

  expect(renderer.root.findByType(FlatList).props.horizontal).toBeFalsy();
});

const history = (store: { getState: () => { library: { history?: any } } }) =>
  store.getState().library.history?.m1;

test('notes what was read, with the chapter label and the number of chapters', async () => {
  const { renderer, store } = await openReader('c2');
  await loaded(renderer);

  await waitFor(() =>
    expect(history(store)).toMatchObject({
      chapterId: 'c2',
      chapterLabel: 'Vol. 1 Ch. 2',
      chapterCount: 4,
      finishedChapterIds: [],
      lastWasExternal: false,
    }),
  );
});

test('counts a chapter as finished once its last page shows', async () => {
  const { renderer, store } = await openReader('c2');
  await loaded(renderer);

  // Di mode scroll halaman terakhir bisa tampil tanpa menjadi yang teratas.
  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(FlatList).props.onViewableItemsChanged!({
      viewableItems: [{ index: 1 } as any, { index: 2 } as any],
      changed: [],
    });
  });

  expect(history(store).finishedChapterIds).toEqual(['c2']);
});

test('notes a chapter read on the official site', async () => {
  const { store } = await openReader('c2', { externalUrl: 'https://publisher.test/2' });

  await waitFor(() =>
    expect(history(store)).toMatchObject({ lastWasExternal: true, finishedChapterIds: [] }),
  );
});

test('notes nothing when the pages never load', async () => {
  const { renderer, store } = await openReader('c2', { atHomeStatus: [500] });
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load the chapter pages."));

  expect(history(store)).toBeUndefined();
});
