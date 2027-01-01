/**
 * @format
 */
import * as fs from '@dr.pogodin/react-native-fs';
import { Alert, Image } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LibraryScreen from '../src/screens/Library';
import MangaDetailScreen from '../src/screens/MangaDetail';
import ReaderScreen from '../src/screens/Reader';
import type { DownloadedChapter } from '../src/types/manga';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const files = (fs as any).__files as Set<string>;

beforeEach(() => {
  files.clear();
  jest.clearAllMocks();
});

const saved = (n: number): DownloadedChapter => ({
  chapterId: `c${n}`,
  mangaId: 'm1',
  mangaTitle: 'Tsukimichi',
  chapterLabel: `Chapter ${n}`,
  chapterNumber: n,
  scanlationGroups: ['Alpha'],
  files: [`chapters/c${n}/001.png`, `chapters/c${n}/002.png`],
  bytes: 3 * 1024 * 1024,
});

const offline = () => fakeProxy(() => ({ status: 503, body: { errors: [] } }));

const store = (downloads: DownloadedChapter[]) =>
  createTestStore([], undefined, undefined, downloads);

type Renderer = ReactTestRenderer.ReactTestRenderer;

const byLabel = (renderer: Renderer, label: string) =>
  renderer.root.findAll(
    (node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )[0];

const press = (renderer: Renderer, label: string) =>
  ReactTestRenderer.act(async () => byLabel(renderer, label).props.onPress());

/** Jawab "Remove" pada dialog konfirmasi. */
const confirmAlerts = () =>
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === 'Remove')?.onPress?.();
  });

async function openSavedChapter(chapterId: string, downloads: DownloadedChapter[]) {
  const navigation = { goBack: jest.fn(), replace: jest.fn() };
  const props: any = { navigation, route: { params: { mangaId: 'm1', chapterId } } };
  const renderer = await renderWithStore(<ReaderScreen {...props} />, store(downloads));
  return { renderer, navigation };
}

describe('reading a downloaded chapter', () => {
  test('shows the saved pages and the credit without any connection', async () => {
    const requests = offline();

    const { renderer } = await openSavedChapter('c1', [saved(1)]);

    await waitFor(() => expect(screenText(renderer)).toContain('1 / 2'));
    expect(renderer.root.findAllByType(Image)[0].props.source.uri).toBe(
      'file:///docs/chapters/c1/001.png',
    );
    expect(screenText(renderer)).toContain('Scan: Alpha · via MangaDex');
    expect(screenText(renderer)).toContain('Chapter 1');
    expect(
      requests.some((url) => /^\/(chapter|at-home)\//.test(url.pathname)),
    ).toBe(false);
  });

  test('moves between downloaded chapters when the chapter list cannot be loaded', async () => {
    offline();

    const { renderer, navigation } = await openSavedChapter('c2', [saved(1), saved(3), saved(2)]);
    await waitFor(() => expect(byLabel(renderer, 'Next chapter').props.disabled).toBe(false));

    ReactTestRenderer.act(() => byLabel(renderer, 'Next chapter').props.onPress());
    expect(navigation.replace).toHaveBeenLastCalledWith(
      'Reader',
      expect.objectContaining({ chapterId: 'c3' }),
    );
    ReactTestRenderer.act(() => byLabel(renderer, 'Previous chapter').props.onPress());
    expect(navigation.replace).toHaveBeenLastCalledWith(
      'Reader',
      expect.objectContaining({ chapterId: 'c1' }),
    );
  });

  // Daftar chapter masih ada di cache, tapi chapter tetangganya tidak bisa dimuat.
  test('keeps a way back when the next chapter turns out to need a connection', async () => {
    fakeProxy((url) => {
      if (url.pathname.endsWith('/aggregate')) {
        const chapters = Object.fromEntries(
          ['1', '2'].map((n) => [n, { chapter: n, id: `c${n}`, others: [], count: 1 }]),
        );
        return { body: { volumes: { none: { volume: 'none', count: 2, chapters } } } };
      }
      return { status: 503, body: { errors: [] } };
    });

    const { renderer, navigation } = await openSavedChapter('c1', [saved(2)]);
    await waitFor(() =>
      expect(screenText(renderer)).toContain("Couldn't load the chapter pages."),
    );

    expect(screenText(renderer)).toContain('Chapter 1');
    ReactTestRenderer.act(() => byLabel(renderer, 'Next chapter').props.onPress());
    expect(navigation.replace).toHaveBeenLastCalledWith(
      'Reader',
      expect.objectContaining({ chapterId: 'c2' }),
    );
  });
});

describe('the Downloads list in Library', () => {
  async function openDownloads(downloads: DownloadedChapter[]) {
    offline();
    const navigation = { navigate: jest.fn() };
    const props: any = { navigation, route: { params: undefined } };
    const testStore = store(downloads);
    const renderer = await renderWithStore(<LibraryScreen {...props} />, testStore);
    await press(renderer, 'Downloads');
    return { renderer, navigation, store: testStore };
  }

  test('says when nothing is downloaded', async () => {
    const { renderer } = await openDownloads([]);
    expect(screenText(renderer)).toContain('No downloaded chapters yet');
  });

  test('lists chapters in reading order and opens one in the Reader', async () => {
    const { renderer, navigation } = await openDownloads([saved(2), saved(1)]);

    const text = screenText(renderer);
    expect(text).toContain('Tsukimichi');
    expect(text.indexOf('Chapter 1')).toBeLessThan(text.indexOf('Chapter 2'));
    expect(text).toContain('3.0 MB');

    await press(renderer, 'Read Tsukimichi, Chapter 1');
    expect(navigation.navigate).toHaveBeenCalledWith('Reader', { mangaId: 'm1', chapterId: 'c1' });
  });

  test('removes a chapter after confirming', async () => {
    const alert = confirmAlerts();
    const { renderer, store: testStore } = await openDownloads([saved(1)]);

    await press(renderer, 'Remove download of Chapter 1');

    expect(alert).toHaveBeenCalled();
    await waitFor(() => expect(testStore.getState().downloads.chapters.c1).toBeUndefined());
    expect(fs.unlink).toHaveBeenCalledWith('/docs/chapters/c1');
  });
});

describe('downloading from the manga page', () => {
  function detailProxy(externalUrl: string | null = null) {
    fakeProxy((url) => {
      if (url.pathname.endsWith('/feed')) {
        return { body: { data: [], total: 0 } };
      }
      if (url.pathname.endsWith('/aggregate')) {
        const chapters = { '1': { chapter: '1', id: 'c1', others: [], count: 1 } };
        return { body: { volumes: { none: { volume: 'none', count: 1, chapters } } } };
      }
      if (url.pathname === '/chapter/c1') {
        return {
          body: {
            data: {
              id: 'c1',
              type: 'chapter',
              relationships: [],
              attributes: {
                chapter: '1',
                title: null,
                translatedLanguage: 'en',
                publishAt: '2026-01-01T00:00:00+00:00',
                externalUrl,
                pages: 1,
              },
            },
          },
        };
      }
      if (url.pathname.startsWith('/at-home/')) {
        return {
          body: { baseUrl: 'https://pages.test', chapter: { hash: 'h', data: ['a.png'], dataSaver: [] } },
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
            relationships: [],
          },
        },
      };
    });
  }

  async function openDetail() {
    const props: any = {
      navigation: { goBack: jest.fn(), navigate: jest.fn() },
      route: { params: { mangaId: 'm1' } },
    };
    const testStore = store([]);
    const metrics = {
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, left: 0, right: 0, bottom: 0 },
    };
    const renderer = await renderWithStore(
      <SafeAreaProvider initialMetrics={metrics}>
        <MangaDetailScreen {...props} />
      </SafeAreaProvider>,
      testStore,
    );
    await waitFor(() => expect(byLabel(renderer, 'Download Chapter 1')).toBeDefined());
    return { renderer, store: testStore };
  }

  test('saves a chapter, then offers to remove it', async () => {
    confirmAlerts();
    detailProxy();
    const { renderer, store: testStore } = await openDetail();

    await press(renderer, 'Download Chapter 1');
    await waitFor(() =>
      expect(byLabel(renderer, 'Remove download of Chapter 1')).toBeDefined(),
    );
    expect(testStore.getState().downloads.chapters.c1.mangaTitle).toBe('Tsukimichi');

    await press(renderer, 'Remove download of Chapter 1');
    await waitFor(() => expect(byLabel(renderer, 'Download Chapter 1')).toBeDefined());
  });

  test('offers another try when the download fails', async () => {
    (fs.downloadFile as jest.Mock).mockImplementationOnce(() => ({
      jobId: 1,
      promise: Promise.reject(new Error('offline')),
    }));
    detailProxy();
    const { renderer } = await openDetail();

    await press(renderer, 'Download Chapter 1');
    await waitFor(() => expect(byLabel(renderer, 'Retry download of Chapter 1')).toBeDefined());

    await press(renderer, 'Retry download of Chapter 1');
    await waitFor(() =>
      expect(byLabel(renderer, 'Remove download of Chapter 1')).toBeDefined(),
    );
  });

  test('says why an official-site chapter cannot be downloaded', async () => {
    detailProxy('https://official.test/1');
    const { renderer } = await openDetail();

    await press(renderer, 'Download Chapter 1');

    await waitFor(() => expect(screenText(renderer)).toContain('Only on the official site'));
  });
});
