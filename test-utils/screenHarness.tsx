import { configureStore } from '@reduxjs/toolkit';
import type { ReactElement } from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Provider } from 'react-redux';

import { mangadexApi } from '../src/api/mangadexApi';
import { activeDownloadsReducer, downloadsReducer } from '../src/store/downloadsSlice';
import libraryReducer from '../src/store/librarySlice';
import settingsReducer from '../src/store/settingsSlice';
import type { DownloadedChapter } from '../src/types/manga';
import type { ReadingHistory } from '../src/utils/readingStatus';

const mounted: Array<{
  renderer: ReactTestRenderer.ReactTestRenderer;
  store: ReturnType<typeof createTestStore>;
}> = [];

// Tanpa ini timer FlatList & cache RTK Query masih hidup setelah test selesai.
afterEach(() => {
  for (const { renderer, store } of mounted.splice(0)) {
    ReactTestRenderer.act(() => {
      renderer.unmount();
      store.dispatch(mangadexApi.util.resetApiState());
    });
  }
  jest.restoreAllMocks();
});

type FakeReply = { status?: number; body: unknown };

/** Palsukan proxy MangaDex di level `fetch` — store & RTK Query tetap asli. */
export function fakeProxy(handler: (url: URL) => FakeReply | Promise<FakeReply>) {
  const requests: URL[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    requests.push(url);
    const { status = 200, body } = await handler(url);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return requests;
}

export function createTestStore(
  bookmarkedMangaIds: string[] = [],
  lastRead?: Record<string, { chapterId: string; page: number }>,
  history?: Record<string, ReadingHistory>,
  downloads: DownloadedChapter[] = [],
) {
  return configureStore({
    reducer: {
      library: libraryReducer,
      settings: settingsReducer,
      downloads: downloadsReducer,
      activeDownloads: activeDownloadsReducer,
      [mangadexApi.reducerPath]: mangadexApi.reducer,
    },
    // Tanpa `lastRead` = bentuk data yang sudah tersimpan di HP versi lama.
    preloadedState: {
      library: { bookmarkedMangaIds, ...(lastRead && { lastRead }), ...(history && { history }) },
      downloads: {
        chapters: Object.fromEntries(downloads.map((chapter) => [chapter.chapterId, chapter])),
      },
    },
    middleware: (getDefault) => getDefault().concat(mangadexApi.middleware),
  });
}

export async function renderWithStore(
  element: ReactElement,
  store: ReturnType<typeof createTestStore>,
) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      // Sama seperti di App: gestur butuh root ini.
      <GestureHandlerRootView>
        <Provider store={store}>{element}</Provider>
      </GestureHandlerRootView>,
    );
  });
  mounted.push({ renderer, store });
  return renderer;
}

/** Tunggu sampai `assertion` lolos (request & re-render berjalan async). */
export async function waitFor(assertion: () => void, attempts = 50) {
  for (let i = 0; ; i++) {
    try {
      assertion();
      return;
    } catch (error) {
      if (i >= attempts) {
        throw error;
      }
      await ReactTestRenderer.act(
        () => new Promise<void>((resolve) => setTimeout(resolve, 10)),
      );
    }
  }
}

/** Semua teks yang tampil di layar, digabung. */
export function screenText(renderer: ReactTestRenderer.ReactTestRenderer): string {
  const texts: string[] = [];
  const walk = (node: any) => {
    if (node == null) return;
    if (typeof node === 'string') texts.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else walk(node.children);
  };
  walk(renderer.toJSON());
  return texts.join('');
}
