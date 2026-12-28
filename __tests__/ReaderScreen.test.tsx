/**
 * @format
 */
import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import ReaderScreen from '../src/screens/Reader';
import {
  createTestStore,
  fakeProxy,
  renderWithStore,
  screenText,
  waitFor,
} from '../test-utils/screenHarness';

const EXTERNAL_URL = 'https://mangaplus.shueisha.co.jp/viewer/150';

function rawChapter(id: string, externalUrl: string | null) {
  return {
    id,
    type: 'chapter',
    attributes: {
      chapter: id,
      title: null,
      translatedLanguage: 'en',
      publishAt: '2026-01-01T00:00:00+00:00',
      externalUrl,
      pages: 0,
    },
  };
}

function renderReader(chapterId: string) {
  const props: any = {
    navigation: { goBack: jest.fn() },
    route: { params: { mangaId: 'manga-1', chapterId } },
  };
  return renderWithStore(<ReaderScreen {...props} />, createTestStore());
}

test('opens an external chapter in the WebView even when it is past the first 100 chapters', async () => {
  fakeProxy((url) => {
    if (url.pathname === '/manga/manga-1/feed') {
      // Sama seperti MangaDex: feed cuma mengembalikan 100 chapter pertama.
      const data = Array.from({ length: 100 }, (_, i) => rawChapter(`c${i + 1}`, null));
      return { body: { data, total: 150 } };
    }
    if (url.pathname === '/chapter/c150') {
      return { body: { data: rawChapter('c150', EXTERNAL_URL) } };
    }
    return { status: 404, body: { errors: [{ detail: 'not found' }] } };
  });

  const renderer = await renderReader('c150');

  await waitFor(() => {
    expect(renderer.root.findByType(WebView).props.source).toEqual({ uri: EXTERNAL_URL });
  });
});

test('shows an error instead of guessing when chapter info cannot be loaded', async () => {
  const requests = fakeProxy(() => ({ status: 500, body: { errors: [{ detail: 'boom' }] } }));

  const renderer = await renderReader('c150');

  await waitFor(() => {
    expect(screenText(renderer)).toContain('Gagal memuat halaman chapter.');
  });
  expect(requests.some((url) => url.pathname.startsWith('/at-home/'))).toBe(false);
});

test('loads page images for a chapter hosted on MangaDex', async () => {
  fakeProxy((url) => {
    if (url.pathname === '/chapter/c150') {
      return { body: { data: rawChapter('c150', null) } };
    }
    return {
      body: {
        baseUrl: 'https://pages.test',
        chapter: { hash: 'h', data: ['1.png', '2.png'], dataSaver: ['1.jpg', '2.jpg'] },
      },
    };
  });

  const renderer = await renderReader('c150');

  await waitFor(() => expect(screenText(renderer)).toContain('1 / 2'));
});

test('keeps the page indicator below the notch / Dynamic Island', async () => {
  fakeProxy((url) =>
    url.pathname === '/chapter/c1'
      ? { body: { data: rawChapter('c1', null) } }
      : { body: { baseUrl: 'https://pages.test', chapter: { hash: 'h', data: ['1.png'], dataSaver: [] } } },
  );

  const renderer = await renderReader('c1');
  await waitFor(() => expect(screenText(renderer)).toContain('1 / 1'));

  const insideTopSafeArea = renderer.root
    .findAllByType(SafeAreaView)
    .filter((area) => area.props.edges?.includes('top'))
    .some((area) =>
      area.findAllByType(Text).some((text) => [text.props.children].flat().join('') === '1 / 1'),
    );
  expect(insideTopSafeArea).toBe(true);
});
