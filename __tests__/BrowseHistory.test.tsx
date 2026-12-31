/**
 * @format
 */
import ReactTestRenderer from 'react-test-renderer';

import BrowseScreen from '../src/screens/Browse';
import type { ReadingHistory } from '../src/utils/readingStatus';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const DAY = 24 * 3600_000;

const rawManga = (id: string, title: string, genres: string[] = []) => ({
  id,
  type: 'manga',
  attributes: {
    title: { en: title },
    altTitles: [],
    description: {},
    status: 'ongoing',
    tags: genres.map((name) => ({
      id: `g-${name.toLowerCase()}`,
      type: 'tag',
      attributes: { name: { en: name }, group: 'genre' },
    })),
  },
  relationships: [],
});

const READ = [
  rawManga('loved', 'Loved', ['Fantasy', 'Action']),
  rawManga('fresh', 'Fresh', ['Romance']),
  rawManga('dropped', 'Dropped', ['Horror']),
  rawManga('site', 'On Site'),
];

const entry = (change: Partial<ReadingHistory>): ReadingHistory => ({
  lastReadAt: Date.now() - DAY,
  days: ['2026-01-01'],
  openedChapterIds: ['c1'],
  finishedChapterIds: [],
  chapterId: 'c1',
  chapterLabel: 'Chapter 1',
  chapterCount: 20,
  lastWasExternal: false,
  readExternally: false,
  ...change,
});

const HISTORY = {
  loved: entry({
    lastReadAt: Date.now() - 3 * DAY,
    days: ['2026-01-01', '2026-01-02'],
    chapterId: 'c4',
    chapterLabel: 'Chapter 4',
  }),
  fresh: entry({ lastReadAt: Date.now() - DAY }),
  dropped: entry({ lastReadAt: Date.now() - 8 * DAY }),
};

const LAST_READ = {
  loved: { chapterId: 'c4', page: 2 },
  fresh: { chapterId: 'c1', page: 0 },
  dropped: { chapterId: 'c1', page: 0 },
};

const POPULAR = [rawManga('hit', 'Hit')];
const PICKS = [
  rawManga('loved', 'Loved'),
  rawManga('saved', 'Saved'),
  rawManga('hit', 'Hit'),
  rawManga('pick1', 'Pick One'),
  rawManga('pick2', 'Pick Two'),
];

interface Options {
  history?: Record<string, ReadingHistory>;
  picks?: typeof PICKS;
  failRead?: boolean;
  /** Manga yang daftar chapter Inggrisnya kosong. */
  noEnglish?: string[];
  /** Manga yang pengecekan chapternya gagal. */
  failCheck?: string[];
  /** Most popular datang belakangan. */
  slowPopular?: boolean;
}

async function openBrowse({
  history = HISTORY,
  picks = PICKS,
  failRead = false,
  noEnglish = [],
  failCheck = [],
  slowPopular = false,
}: Options = {}) {
  const state = { failRead };
  const requests = fakeProxy((url) => {
    const params = url.searchParams;
    if (url.pathname.endsWith('/aggregate')) {
      const mangaId = url.pathname.split('/').slice(-2)[0];
      if (failCheck.includes(mangaId)) {
        return { status: 429, body: {} };
      }
      // MangaDex mengirim array kosong, bukan objek, kalau tidak ada chapter.
      return { body: { volumes: noEnglish.includes(mangaId) ? [] : { '1': { chapters: {} } } } };
    }
    if (url.pathname.endsWith('/manga/tag')) {
      return { body: { data: [] } };
    }
    if (url.pathname.endsWith('/chapter')) {
      return { body: { data: [] } };
    }
    if (params.has('ids[]')) {
      return state.failRead
        ? { status: 500, body: { errors: [{ detail: 'boom' }] } }
        : { body: { data: READ.filter((m) => params.getAll('ids[]').includes(m.id)) } };
    }
    if (params.get('includedTagsMode') === 'OR') {
      return { body: { data: picks, total: picks.length } };
    }
    if (params.has('order[followedCount]')) {
      const reply = { body: { data: POPULAR, total: 1 } };
      return slowPopular
        ? new Promise<typeof reply>((resolve) => setTimeout(() => resolve(reply), 100))
        : reply;
    }
    return { body: { data: [rawManga('g1', 'Grid One')], total: 1 } };
  });
  const navigate = jest.fn();
  const props: any = { navigation: { navigate }, route: { params: undefined } };
  const store = createTestStore(['saved'], LAST_READ, history);
  const renderer = await renderWithStore(<BrowseScreen {...props} />, store);
  await waitFor(() => expect(screenText(renderer)).toContain('Grid One'));
  const picksRequests = () =>
    requests.filter((url) => url.searchParams.get('includedTagsMode') === 'OR');
  const checks = () => requests.filter((url) => url.pathname.endsWith('/aggregate'));
  return { renderer, requests, navigate, state, picksRequests, checks };
}

type Renderer = ReactTestRenderer.ReactTestRenderer;

const cards = (renderer: Renderer, shelf: string) => [
  ...new Set(
    (renderer.root.findAllByProps({ testID: shelf })[0]?.findAll(
      (node) =>
        typeof node.props.onPress === 'function' &&
        typeof node.props.accessibilityLabel === 'string',
    ) ?? []).map((node) => node.props.accessibilityLabel as string),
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

test('offers what to continue, preferred first, without the dropped manga', async () => {
  const { renderer, navigate } = await openBrowse();

  await waitFor(() =>
    expect(cards(renderer, 'continue-shelf')).toEqual([
      'Loved, Chapter 4, Page 3',
      'Fresh, Chapter 1, Page 1',
    ]),
  );

  await press(renderer, 'Loved, Chapter 4, Page 3');
  expect(navigate).toHaveBeenCalledWith('Reader', { mangaId: 'loved', chapterId: 'c4' });
});

test('shows no page number for a chapter read on an official site', async () => {
  const site = entry({ lastWasExternal: true, readExternally: true });
  const { renderer } = await openBrowse({ history: { site } as any });

  // `site` tidak punya posisi tersimpan selain catatannya sendiri.
  await waitFor(() =>
    expect(cards(renderer, 'continue-shelf')).toEqual(['On Site, Chapter 1']),
  );
});

test('keeps both new shelves out of a first visit', async () => {
  const { renderer, requests } = await openBrowse({ history: {} });

  expect(screenText(renderer)).not.toContain('Continue reading');
  expect(screenText(renderer)).not.toContain('For you');
  expect(requests.filter((url) => url.searchParams.has('ids[]'))).toHaveLength(0);
});

test('offers a retry when the manga to continue cannot be loaded', async () => {
  const { renderer, state } = await openBrowse({ failRead: true });
  await waitFor(() => expect(screenText(renderer)).toContain("Couldn't load this list."));

  state.failRead = false;
  await press(renderer, 'Try again');

  await waitFor(() => expect(cards(renderer, 'continue-shelf')).toHaveLength(2));
});

test('suggests popular manga in the genres of preferred manga, without repeats', async () => {
  const { renderer, navigate, picksRequests } = await openBrowse();

  // Sudah dibaca, di-bookmark, dan sudah ada di Most popular dibuang.
  await waitFor(() =>
    expect(cards(renderer, 'for-you-shelf')).toEqual(['Pick One', 'Pick Two']),
  );
  expect(screenText(renderer)).toContain('Because you read Fantasy and Action');
  const params = picksRequests()[0].searchParams;
  // Hanya genre manga preferred; Romance milik manga netral.
  expect(params.getAll('includedTags[]')).toEqual(['g-fantasy', 'g-action']);
  expect(params.get('order[followedCount]')).toBe('desc');
  expect(params.get('limit')).toBe('40');
  expect(params.getAll('availableTranslatedLanguage[]')).toEqual(['en']);

  await press(renderer, 'Pick One');
  expect(navigate).toHaveBeenCalledWith('MangaDetail', { mangaId: 'pick1' });
});

test('asks for no suggestions without a preferred manga', async () => {
  const { renderer, picksRequests } = await openBrowse({ history: { fresh: HISTORY.fresh } as any });
  await waitFor(() => expect(cards(renderer, 'continue-shelf')).toHaveLength(1));

  expect(screenText(renderer)).not.toContain('For you');
  expect(picksRequests()).toHaveLength(0);
});

test('hides For you when nothing new is left to suggest', async () => {
  const { renderer, picksRequests } = await openBrowse({ picks: PICKS.slice(0, 3) });
  await waitFor(() => expect(picksRequests()).toHaveLength(1));

  await waitFor(() => expect(screenText(renderer)).not.toContain('For you'));
});

// MangaDex menandai sebagian judul punya terjemahan Inggris padahal chapternya
// sudah diturunkan (mis. One-Punch Man), jadi daftar chapternya yang dicek.
test('leaves out suggestions that have no English chapters', async () => {
  const { renderer, checks } = await openBrowse({ noEnglish: ['pick1'] });

  await waitFor(() => expect(cards(renderer, 'for-you-shelf')).toEqual(['Pick Two']));
  expect(checks()[0].searchParams.getAll('translatedLanguage[]')).toEqual(['en']);
});

test('hides For you when no suggestion has English chapters', async () => {
  const { renderer, checks } = await openBrowse({ noEnglish: ['pick1', 'pick2'] });
  await waitFor(() => expect(checks()).toHaveLength(2));

  await waitFor(() => expect(screenText(renderer)).not.toContain('For you'));
});

test('keeps a suggestion whose chapter list cannot be checked', async () => {
  const { renderer } = await openBrowse({ failCheck: ['pick1'] });

  await waitFor(() =>
    expect(cards(renderer, 'for-you-shelf')).toEqual(['Pick One', 'Pick Two']),
  );
});

test('waits for Most popular before checking chapters', async () => {
  const { renderer, checks } = await openBrowse({ slowPopular: true });

  await waitFor(() =>
    expect(cards(renderer, 'for-you-shelf')).toEqual(['Pick One', 'Pick Two']),
  );
  // 'hit' ada di Most popular, jadi tidak pernah perlu ditanyakan.
  expect(checks()).toHaveLength(2);
});

test('stops checking once the shelf is full', async () => {
  const picks = Array.from({ length: 25 }, (_, i) => rawManga(`p${i}`, `Title ${i}`));
  const { renderer, checks } = await openBrowse({ picks, noEnglish: ['p0'] });

  await waitFor(() => expect(cards(renderer, 'for-you-shelf')).toHaveLength(10), 300);
  // Tiga kelompok berisi lima; sisanya tidak perlu ditanyakan.
  expect(checks()).toHaveLength(15);
});

test('orders the sections from Continue reading down to All manga', async () => {
  const { renderer } = await openBrowse();
  await waitFor(() => expect(cards(renderer, 'for-you-shelf')).toHaveLength(2));

  const text = screenText(renderer);
  const positions = ['Continue reading', 'New chapters', 'For you', 'Most popular', 'All manga'].map(
    (title) => text.indexOf(title),
  );

  expect(positions).toEqual([...positions].sort((a, b) => a - b));
  expect(positions[0]).toBeGreaterThanOrEqual(0);
});
