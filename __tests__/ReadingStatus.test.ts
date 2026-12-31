/**
 * @format
 */
import libraryReducer, { recordReading } from '../src/store/librarySlice';
import type { MangaListItem } from '../src/types/manga';
import {
  continueReadingIds,
  favoriteGenres,
  readingStatus,
  type ReadingHistory,
} from '../src/utils/readingStatus';

/** Jam siang waktu lokal, supaya tanggalnya sama di zona waktu mana pun. */
const at = (day: number, hour = 12) => new Date(2026, 0, day, hour).getTime();
const NOW = at(30);

/** Dicoba sebentar 7 hari lalu lalu ditinggal: contoh manga unpreferred. */
const abandoned: ReadingHistory = {
  lastReadAt: at(23),
  days: ['2026-01-23'],
  openedChapterIds: ['c1'],
  finishedChapterIds: [],
  chapterId: 'c1',
  chapterLabel: 'Chapter 1',
  chapterCount: 20,
  lastWasExternal: false,
  readExternally: false,
};

const status = (change: Partial<ReadingHistory> = {}, isBookmarked = false) =>
  readingStatus({ ...abandoned, ...change }, { now: NOW, isBookmarked });

test('drops a manga that was tried briefly and left for a week', () => {
  expect(status()).toBe('unpreferred');
});

test.each<[string, Partial<ReadingHistory>]>([
  ['was read less than 7 days ago', { lastReadAt: at(23, 13) }],
  ['had a second chapter opened', { openedChapterIds: ['c1', 'c2'] }],
  ['had a chapter finished', { finishedChapterIds: ['c1'] }],
  ['only has 5 chapters', { chapterCount: 5 }],
  ['has an unknown number of chapters', { chapterCount: null }],
  ['was read on an official site', { readExternally: true }],
])('keeps a manga that %s', (_, change) => {
  expect(status(change)).toBe('neutral');
});

test('keeps a bookmarked manga', () => {
  expect(status({}, true)).toBe('neutral');
});

test.each<[string, Partial<ReadingHistory>]>([
  ['was read on two days', { days: ['2026-01-20', '2026-01-23'] }],
  ['has three finished chapters', { finishedChapterIds: ['c1', 'c2', 'c3'] }],
])('prefers a manga that %s', (_, change) => {
  expect(status(change)).toBe('preferred');
});

test('lists what to continue: preferred first, then newest, without the dropped', () => {
  const history: Record<string, ReadingHistory> = {
    dropped: abandoned,
    older: { ...abandoned, lastReadAt: at(28) },
    newer: { ...abandoned, lastReadAt: at(29) },
    loved: { ...abandoned, lastReadAt: at(24), days: ['2026-01-20', '2026-01-24'] },
  };

  expect(continueReadingIds(history, [], NOW)).toEqual(['loved', 'newer', 'older']);
});

const manga = (id: string, genres: string[], themes: string[] = []): MangaListItem => ({
  id,
  title: id,
  coverUrl: null,
  status: 'ongoing',
  tags: [
    ...genres.map((name) => ({ id: name.toLowerCase(), name, group: 'genre' })),
    ...themes.map((name) => ({ id: name.toLowerCase(), name, group: 'theme' })),
  ],
});

test('picks the three most common genres, ignoring other tag groups', () => {
  const read = [
    manga('a', ['Drama', 'Action'], ['School']),
    manga('b', ['Action', 'Comedy'], ['School']),
    manga('c', ['Action', 'Comedy', 'Horror'], ['School']),
  ];

  // Drama dan Horror sama-sama sekali; yang muncul lebih dulu menang.
  expect(favoriteGenres(read).map((tag) => tag.name)).toEqual(['Action', 'Comedy', 'Drama']);
});

const empty = { bookmarkedMangaIds: [] };
const read = (day: number, chapterId: string, extra: object = {}) =>
  recordReading({
    mangaId: 'm1',
    chapterId,
    at: at(day),
    finished: false,
    external: false,
    ...extra,
  });

test('keeps only as much history as the rules need', () => {
  const actions = [
    read(1, 'c1', { finished: true }),
    read(2, 'c2', { finished: true }),
    read(3, 'c3', { finished: true }),
    read(4, 'c4', { finished: true, chapterLabel: 'Chapter 4', chapterCount: 30 }),
  ];

  const state = actions.reduce(libraryReducer, empty);

  expect(state).toEqual({
    bookmarkedMangaIds: [],
    history: {
      m1: {
        lastReadAt: at(4),
        days: ['2026-01-01', '2026-01-02'],
        openedChapterIds: ['c1', 'c2'],
        finishedChapterIds: ['c1', 'c2', 'c3'],
        chapterId: 'c4',
        chapterLabel: 'Chapter 4',
        chapterCount: 30,
        lastWasExternal: false,
        readExternally: false,
      },
    },
  });
});

test('counts a chapter and a day once, and keeps what a later record lacks', () => {
  const actions = [
    read(1, 'c1', { chapterLabel: 'Chapter 1', chapterCount: 30, external: true }),
    read(1, 'c1'),
  ];

  const history = actions.reduce(libraryReducer, empty).history!.m1;

  expect(history.days).toEqual(['2026-01-01']);
  expect(history.openedChapterIds).toEqual(['c1']);
  expect(history.chapterLabel).toBe('Chapter 1');
  expect(history.chapterCount).toBe(30);
  expect(history.readExternally).toBe(true);
  expect(history.lastWasExternal).toBe(false);
});

test('forgets the old label when another chapter has none yet', () => {
  const actions = [read(1, 'c1', { chapterLabel: 'Chapter 1' }), read(1, 'c2')];

  expect(actions.reduce(libraryReducer, empty).history!.m1.chapterLabel).toBeNull();
});
