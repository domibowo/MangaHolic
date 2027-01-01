# Mangaholic

[![CI](https://github.com/domibowo/MangaHolic/actions/workflows/ci.yml/badge.svg)](https://github.com/domibowo/MangaHolic/actions/workflows/ci.yml)

A manga reader for Android and iOS, built with React Native CLI (bare
workflow) and TypeScript on top of the [MangaDex API](https://api.mangadex.org/docs).

| Browse | Search | Detail | Chapters |
|---|---|---|---|
| <img src="docs/screenshots/browse.png" width="200" alt="Browse screen with continue reading, new chapters and for you sections"> | <img src="docs/screenshots/search.png" width="200" alt="Search results for Frieren"> | <img src="docs/screenshots/detail.png" width="200" alt="Manga detail screen"> | <img src="docs/screenshots/chapters.png" width="200" alt="Chapter list with upload dates and download buttons, two chapters ticked as downloaded"> |

| Reader | Library | Downloads | Dark mode |
|---|---|---|---|
| <img src="docs/screenshots/reader.png" width="200" alt="Reader in warm reading mode with the Warmth slider and the scanlation credit"> | <img src="docs/screenshots/library.png" width="200" alt="Library with bookmarked manga and the Theme menu"> | <img src="docs/screenshots/downloads.png" width="200" alt="Downloaded chapters with their sizes"> | <img src="docs/screenshots/dark.png" width="200" alt="Browse screen in dark mode"> |

## Demo

<img src="docs/demo.gif" width="300" alt="The app opening, scrolling Browse, returning to the top, opening a manga and searching for Frieren">

## Features

- **Browse** in three sections: the latest English chapters, the ten most
  followed manga, and every manga with infinite scroll. Filter the last one by
  genre and publication status, and sort it by rating, popularity, latest
  update or newest. Pull down to reload all three.
- **Search** by title, with debounced input and infinite scroll.
- **Manga detail** with cover, authors, tags, synopsis and chapter list with upload dates,
  sortable newest or oldest first.
- **Reader** with page-by-page and continuous scroll modes, previous and next
  chapter buttons, and a retry for pages that fail to load. Chapters that are
  only published on an official external site open in an in-app WebView.
  The Reader credits the scanlation group and MangaDex.
- **Zoom** in page-by-page mode: pinch, double tap, and drag while zoomed.
- **Warm reading mode** that turns white pages cream to ease eye strain, with a
  slider to make it weaker or stronger.
- **Offline reading.** Download chapters one by one; they are listed in the
  Library and open without a connection.
- **Dark mode** that follows the phone, with a System / Light / Dark choice.
- Text contrast of at least 4.5:1, labelled icon buttons and 44 pt touch
  targets.
- **Continue reading** from the last chapter and page of each manga, both on the
  detail page and in a row at the top of Browse.
- **For you**, suggestions from the genres of the manga you keep coming back to.
  A manga tried briefly and left for a week drops out of Continue reading.
  Everything is worked out on the device.
- **Library** of bookmarked manga, stored on the device.

## Tech stack

| Concern | Choice |
|---|---|
| App | React Native 0.87 (CLI, no Expo), React 19, TypeScript |
| Data fetching and cache | Redux Toolkit Query |
| Local state | Redux Toolkit, redux-persist, react-native-mmkv |
| Navigation | React Navigation (bottom tabs, native stack) |
| Styling | NativeWind (Tailwind), lucide icons |
| Gestures | react-native-gesture-handler, Reanimated |
| Downloaded pages | @dr.pogodin/react-native-fs |
| Warmth slider | @react-native-community/slider |
| Proxy | Cloudflare Worker ([mangadex-proxy](https://github.com/domibowo/mangadex-proxy)) |
| Tests | Jest, react-test-renderer |

## Architecture

```
Screens ──► RTK Query (src/api) ──► Cloudflare Worker ──► api.mangadex.org
   │                                                  └─► uploads.mangadex.org
   └──────► librarySlice (src/store) ──► MMKV
```

- `src/api` is the only layer that touches the network. It maps raw MangaDex
  responses to the app's own types, so screens never see the API's shape.
- Server data stays in the RTK Query cache. Bookmarks, reading positions,
  settings and the list of downloads are persisted.
- Components receive props only; screens own data and navigation.

```
src/
├── api/          RTK Query endpoints, response mappers
├── components/   Reusable UI
├── hooks/        Hooks shared between screens
├── navigation/   Tab and stack navigators
├── screens/      Browse, Search, Library, MangaDetail, Reader
├── store/        Redux store: bookmarks, reading positions, settings, downloads
├── types/        Domain types
└── utils/        Pure helpers, such as chapter ordering
```

## Why there is a proxy

MangaDex is blocked by DNS in Indonesia, so a direct request from a phone
fails. That applies to the API and also to the cover image CDN, which only
showed up once covers stayed blank. All API and cover requests therefore go
through a small Cloudflare Worker that forwards `GET` requests and caches the
responses at the edge.

The trade-off: the app now depends on that Worker being up.

## Problems worth a look

- **Chapters came out in the wrong order.** JavaScript iterates integer-like
  object keys (`"25"`) before others (`"113.2"`), whatever order the API sent.
  Chapters are now sorted explicitly.
- **Chapters past 100 broke.** The chapter feed is paginated, so the Reader
  could not find later chapters in it. It now fetches the chapter by id.
- **An official reader site redirected to spam.** WebView navigation is
  restricted to the publisher's domain. React Native's `URL` reads
  `https://spam.example/x@publisher.com` as `publisher.com`, so the hostname is
  parsed by the app instead.
- **iOS swipe-back fought page swiping.** The back gesture is disabled on the
  Reader only.

The full decision log is in [DECISIONS.md](./DECISIONS.md) (in Indonesian).

## Getting started

Requirements: Node 22.11 or newer, Yarn 1, and the
[React Native environment](https://reactnative.dev/docs/set-up-your-environment)
for Android Studio and/or Xcode.

```bash
yarn install
```

```bash
yarn start
```

Android, with an emulator or device connected:

```bash
yarn android
```

iOS (install the pods once, and again after native dependencies change):

```bash
bundle install && (cd ios && bundle exec pod install)
```

```bash
yarn ios
```

The proxy URL is set in [`src/api/config.ts`](./src/api/config.ts). To run your
own, deploy [mangadex-proxy](https://github.com/domibowo/mangadex-proxy) and
change that value.

## Checks

```bash
yarn test
```

```bash
yarn lint
```

```bash
yarn tsc --noEmit
```

Screen tests run against the real Redux store, with only `fetch` faked. GitHub
Actions runs all three checks on every pull request and push to `main`.

## Status and known limitations

The manga MVP is feature complete and was checked on the iOS Simulator and an
Android emulator.

- There is no content rating filter.
- Zoom is not available in continuous scroll mode.
- Downloads are full quality, run only while the app is open, and are not
  available for chapters that live on an official external site.
- Image load results are not reported to MangaDex@Home, which the MangaDex API
  rules ask for.
- On Android, `react-native-webview` allows a navigation if the domain check
  does not answer within 250 ms, so a redirect can slip through on a slow
  device.
- The bookmark list needs a connection to display, since only ids are stored.
- Screen readers and large font sizes have not been tried on a device.

The roadmap is in [TODO.md](./TODO.md), the design tokens in
[DESIGN.md](./DESIGN.md).

## Credits

Manga data, covers and pages come from [MangaDex](https://mangadex.org) and the
scanlation groups that upload there. All manga and artwork belong to their
respective authors and publishers, including what appears in the screenshots.
This is a non-commercial portfolio project, not affiliated with MangaDex.

## License

The code is released under the [MIT License](./LICENSE). The license does not
cover the manga covers in the screenshots, which belong to their owners, or the
bundled Fraunces and Inter fonts, which are under the
[SIL Open Font License](https://openfontlicense.org).
