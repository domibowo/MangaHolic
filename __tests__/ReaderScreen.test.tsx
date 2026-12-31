/**
 * @format
 */
import { StatusBar, Text } from 'react-native';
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

function rawChapter(id: string, externalUrl: string | null, groups: string[] = []) {
  return {
    id,
    type: 'chapter',
    relationships: [
      ...groups.map((name, i) => ({ id: `g${i}`, type: 'scanlation_group', attributes: { name } })),
      { id: 'u1', type: 'user' },
    ],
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
    expect(screenText(renderer)).toContain('load the chapter pages.');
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

/** Proxy palsu untuk satu chapter yang halamannya di-host MangaDex. */
function hostedChapter(groups: string[]) {
  return fakeProxy((url) =>
    url.pathname === '/chapter/c1'
      ? { body: { data: rawChapter('c1', null, groups) } }
      : { body: { baseUrl: 'https://pages.test', chapter: { hash: 'h', data: ['1.png'], dataSaver: [] } } },
  );
}

test('credits every scanlation group and MangaDex on a hosted chapter', async () => {
  const requests = hostedChapter(['Alpha Scans', 'Beta TL']);

  const renderer = await renderReader('c1');

  await waitFor(() =>
    expect(screenText(renderer)).toContain('Scan: Alpha Scans, Beta TL · via MangaDex'),
  );
  // Tanpa includes[] MangaDex cuma mengirim id grup, bukan namanya.
  expect(requests[0].searchParams.getAll('includes[]')).toContain('scanlation_group');
});

test('still credits MangaDex when the chapter has no group', async () => {
  hostedChapter([]);

  const renderer = await renderReader('c1');

  await waitFor(() => expect(screenText(renderer)).toContain('via MangaDex'));
  expect(screenText(renderer)).not.toContain('Scan:');
});

test('credits the group on an external chapter too', async () => {
  fakeProxy(() => ({ body: { data: rawChapter('c1', EXTERNAL_URL, ['MangaPlus']) } }));

  const renderer = await renderReader('c1');

  await waitFor(() => expect(screenText(renderer)).toContain('Scan: MangaPlus · via MangaDex'));
});

/** Buka chapter eksternal, lalu tanya WebView-nya: navigasi ke `url` diizinkan? */
async function openExternalReader(externalUrl: string) {
  fakeProxy(() => ({ body: { data: rawChapter('c1', externalUrl) } }));
  const renderer = await renderReader('c1');
  await waitFor(() => {
    expect(renderer.root.findByType(WebView).props.source).toEqual({ uri: externalUrl });
  });
  const { onShouldStartLoadWithRequest } = renderer.root.findByType(WebView).props;

  return (url: string): boolean => {
    // Jest memakai `URL` Node, device memakai `URL` React Native yang
    // membaca hostname secara berbeda. Pakai yang di device.
    const NodeURL = globalThis.URL;
    // eslint-disable-next-line @react-native/no-deep-imports -- tidak diekspor di top level
    globalThis.URL = require('react-native/Libraries/Blob/URL').URL;
    try {
      return onShouldStartLoadWithRequest!({ url } as any);
    } finally {
      globalThis.URL = NodeURL;
    }
  };
}

test.each([
  'https://www.tappytoon.com/en/chapters/1',
  'https://tappytoon.com/',
  'https://account.tappytoon.com:443/login?email=a@b.com',
  'HTTPS://WWW.TAPPYTOON.COM/',
])('allows the publisher to navigate to %s', async (url) => {
  const allows = await openExternalReader('https://www.tappytoon.com/en/chapters/1');

  expect(allows(url)).toBe(true);
});

test.each([
  'https://spam.example/',
  'https://eviltappytoon.com/',
  'https://tappytoon.com.spam.example/',
  'https://spam.example/x@tappytoon.com',
  'https://spam.example/?r=a@tappytoon.com',
  'https://spam.example\\@tappytoon.com/',
  'about:blank',
])('blocks a redirect to %s', async (url) => {
  const allows = await openExternalReader('https://www.tappytoon.com/en/chapters/1');

  expect(allows(url)).toBe(false);
});

test('does not treat a shared suffix like .co.jp as the publisher domain', async () => {
  const allows = await openExternalReader('https://mangaplus.shueisha.co.jp/viewer/1');

  expect(allows('https://www.shueisha.co.jp/')).toBe(true);
  expect(allows('https://spam.co.jp/')).toBe(false);
});

// Reader berlatar hitam; ikon gelap bawaan app tidak terlihat di sana.
test.each([
  ['external', EXTERNAL_URL],
  ['hosted', null],
])('uses light status bar icons on the %s chapter screen', async (_, externalUrl) => {
  fakeProxy((url) =>
    url.pathname === '/chapter/c1'
      ? { body: { data: rawChapter('c1', externalUrl) } }
      : { body: { baseUrl: 'https://pages.test', chapter: { hash: 'h', data: ['1.png'], dataSaver: [] } } },
  );

  const renderer = await renderReader('c1');
  await waitFor(() => expect(screenText(renderer)).toContain(externalUrl ? 'MangaDex' : '1 / 1'));

  expect(renderer.root.findAllByType(StatusBar).map((bar) => bar.props.barStyle)).toContain(
    'light-content',
  );
});
