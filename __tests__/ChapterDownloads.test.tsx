/**
 * @format
 */
import * as fs from '@dr.pogodin/react-native-fs';
import ReactTestRenderer from 'react-test-renderer';

import { useChapterDownloads } from '../src/hooks/useChapterDownloads';
import { useDownloadCleanup } from '../src/hooks/useDownloadCleanup';
import { createTestStore, fakeProxy, renderWithStore, waitFor } from '../test-utils/screenHarness';

const files = (fs as any).__files as Set<string>;

beforeEach(() => {
  files.clear();
  jest.clearAllMocks();
});

const TARGET = {
  mangaId: 'manga-1',
  mangaTitle: 'Test Manga',
  chapterId: 'c1',
  chapterLabel: 'Chapter 1',
  chapterNumber: 1,
};

function proxy(externalUrl: string | null = null) {
  return fakeProxy((url) => {
    if (url.pathname === '/chapter/c1') {
      return {
        body: {
          data: {
            id: 'c1',
            type: 'chapter',
            relationships: [{ id: 'g', type: 'scanlation_group', attributes: { name: 'Alpha' } }],
            attributes: {
              chapter: '1',
              title: null,
              translatedLanguage: 'en',
              publishAt: '2026-01-01T00:00:00+00:00',
              externalUrl,
              pages: 2,
            },
          },
        },
      };
    }
    return {
      body: {
        baseUrl: 'https://pages.test',
        chapter: { hash: 'h', data: ['a.png', 'b.jpg'], dataSaver: ['a.jpg', 'b.jpg'] },
      },
    };
  });
}

async function setUp() {
  const store = createTestStore();
  let api!: ReturnType<typeof useChapterDownloads>;
  function Probe() {
    api = useChapterDownloads();
    return null;
  }
  await renderWithStore(<Probe />, store);
  const download = () => ReactTestRenderer.act(async () => api.download(TARGET));
  const remove = () => ReactTestRenderer.act(async () => api.remove('c1'));
  return { store, download, remove };
}

test('saves every page and remembers what is needed to read it offline', async () => {
  proxy();
  const { store, download } = await setUp();

  await download();

  await waitFor(() => expect(store.getState().downloads.chapters.c1).toBeDefined());
  expect(store.getState().downloads.chapters.c1).toMatchObject({
    ...TARGET,
    scanlationGroups: ['Alpha'],
    // Relatif: letak folder app bisa berubah setelah update.
    files: ['chapters/c1/001.png', 'chapters/c1/002.jpg'],
    bytes: 2000,
  });
  expect([...files]).toEqual(['/docs/chapters/c1/001.png', '/docs/chapters/c1/002.jpg']);
  expect(store.getState().activeDownloads.c1).toBeUndefined();
  // File yang bisa diunduh lagi tidak boleh ikut backup iCloud.
  expect(fs.mkdir).toHaveBeenCalledWith('/docs/chapters/c1', {
    NSURLIsExcludedFromBackupKey: true,
  });
});

test('leaves nothing behind when a page cannot be downloaded', async () => {
  proxy();
  (fs.downloadFile as jest.Mock)
    .mockImplementationOnce(({ toFile }) => {
      files.add(toFile);
      return { jobId: 1, promise: Promise.resolve({ statusCode: 200, bytesWritten: 1000 }) };
    })
    .mockImplementationOnce(() => ({
      jobId: 2,
      promise: Promise.resolve({ statusCode: 500, bytesWritten: 0 }),
    }));
  const { store, download } = await setUp();

  await download();

  await waitFor(() => expect(store.getState().activeDownloads.c1?.status).toBe('failed'));
  expect(store.getState().downloads.chapters.c1).toBeUndefined();
  expect([...files]).toEqual([]);
});

test('does not try to save a chapter that lives on the official site', async () => {
  const requests = proxy('https://official.test/1');
  const { store, download } = await setUp();

  await download();

  await waitFor(() => expect(store.getState().activeDownloads.c1?.status).toBe('external'));
  expect(requests.some((url) => url.pathname.startsWith('/at-home/'))).toBe(false);
  expect(fs.downloadFile).not.toHaveBeenCalled();
});

test('deletes the files when a download is removed', async () => {
  proxy();
  const { store, download, remove } = await setUp();
  await download();
  await waitFor(() => expect(store.getState().downloads.chapters.c1).toBeDefined());

  await remove();

  expect(store.getState().downloads.chapters.c1).toBeUndefined();
  expect([...files]).toEqual([]);
});

test('throws away pages left behind when the app was closed mid-download', async () => {
  files.add('/docs/chapters/saved/001.png');
  files.add('/docs/chapters/half-done/001.png');
  const chapter = {
    ...TARGET,
    chapterId: 'saved',
    scanlationGroups: [],
    files: ['chapters/saved/001.png'],
    bytes: 1,
  };
  function Probe() {
    useDownloadCleanup();
    return null;
  }

  await renderWithStore(<Probe />, createTestStore([], undefined, undefined, [chapter]));

  await waitFor(() => expect([...files]).toEqual(['/docs/chapters/saved/001.png']));
});
