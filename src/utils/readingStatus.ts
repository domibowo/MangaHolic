import type { MangaListItem, Tag } from '../types/manga';

/** Catatan baca satu manga. Daftarnya dibatasi sebanyak yang dipakai aturan. */
export interface ReadingHistory {
  lastReadAt: number;
  /** Tanggal lokal `YYYY-MM-DD`. */
  days: string[];
  openedChapterIds: string[];
  finishedChapterIds: string[];
  /** Chapter yang terakhir dibaca beserta labelnya (kalau sudah diketahui). */
  chapterId: string;
  chapterLabel: string | null;
  /** Jumlah chapter manga; `null` selama belum diketahui. */
  chapterCount: number | null;
  lastWasExternal: boolean;
  readExternally: boolean;
}

export type ReadingStatus = 'preferred' | 'unpreferred' | 'neutral';

const PREFERRED_DAYS = 2;
const PREFERRED_FINISHED_CHAPTERS = 3;
const UNPREFERRED_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
/** Manga dengan chapter sebanyak ini atau kurang dianggap masih baru. */
const FEW_CHAPTERS = 5;
/** Jumlah kartu di rak Continue reading. */
export const CONTINUE_LIMIT = 10;
const GENRE_LIMIT = 3;

export const HISTORY_LIMITS = {
  days: PREFERRED_DAYS,
  openedChapters: 2,
  finishedChapters: PREFERRED_FINISHED_CHAPTERS,
};

export function toLocalDay(time: number): string {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Aturannya di DECISIONS.md #031. */
export function readingStatus(
  history: ReadingHistory,
  { now, isBookmarked }: { now: number; isBookmarked: boolean },
): ReadingStatus {
  if (
    history.days.length >= PREFERRED_DAYS ||
    history.finishedChapterIds.length >= PREFERRED_FINISHED_CHAPTERS
  ) {
    return 'preferred';
  }
  const wasAbandoned =
    history.openedChapterIds.length === 1 &&
    history.finishedChapterIds.length === 0 &&
    now - history.lastReadAt >= UNPREFERRED_AFTER_MS &&
    // Jumlah yang belum diketahui dianggap sedikit.
    (history.chapterCount ?? 0) > FEW_CHAPTERS &&
    !history.readExternally &&
    !isBookmarked;
  return wasAbandoned ? 'unpreferred' : 'neutral';
}

/**
 * Semua manga yang masih layak dilanjutkan, preferred di depan lalu yang paling
 * baru dibaca.
 */
export function continueReadingIds(
  history: Record<string, ReadingHistory>,
  bookmarkedIds: string[],
  now: number,
): string[] {
  return Object.entries(history)
    .map(([mangaId, entry]) => ({
      mangaId,
      lastReadAt: entry.lastReadAt,
      status: readingStatus(entry, { now, isBookmarked: bookmarkedIds.includes(mangaId) }),
    }))
    .filter((item) => item.status !== 'unpreferred')
    .sort(
      (a, b) =>
        Number(b.status === 'preferred') - Number(a.status === 'preferred') ||
        b.lastReadAt - a.lastReadAt,
    )
    .map((item) => item.mangaId);
}

/** Genre yang paling sering muncul; kalau seri, yang lebih dulu muncul menang. */
export function favoriteGenres(manga: MangaListItem[]): Tag[] {
  const counts = new Map<string, { tag: Tag; count: number }>();
  for (const tag of manga.flatMap((item) => item.tags)) {
    if (tag.group !== 'genre') {
      continue;
    }
    const entry = counts.get(tag.id) ?? { tag, count: 0 };
    entry.count += 1;
    counts.set(tag.id, entry);
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, GENRE_LIMIT)
    .map((entry) => entry.tag);
}
