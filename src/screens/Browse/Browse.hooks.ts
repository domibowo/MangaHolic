import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import {
  useGetLatestChaptersQuery,
  useGetMangaByIdsQuery,
  useGetMangaWithEnglishChaptersQuery,
  useGetRecommendedMangaQuery,
} from '../../api/mangadexApi';
import type { RootState } from '../../store';
import type { LatestChapter, MangaListItem } from '../../types/manga';
import {
  CONTINUE_LIMIT,
  continueReadingIds,
  favoriteGenres,
  readingStatus,
} from '../../utils/readingStatus';

/** Jumlah manga di rak "For you". */
const FOR_YOU_LIMIT = 10;

export type LatestChapterWithManga = LatestChapter & { manga: MangaListItem };

/** Chapter Inggris terbaru beserta manganya, satu per manga, terbaru dulu. */
export function useLatestChapters() {
  const chapters = useGetLatestChaptersQuery();
  const mangaIds = useMemo(
    () => chapters.data?.map((chapter) => chapter.mangaId) ?? [],
    [chapters.data],
  );
  // Feed chapter tidak membawa cover, jadi manganya diambil terpisah.
  const manga = useGetMangaByIdsQuery(mangaIds, { skip: mangaIds.length === 0 });

  const items = useMemo(() => {
    const byId = new Map(manga.data?.map((item) => [item.id, item]));
    return (chapters.data ?? []).flatMap((chapter): LatestChapterWithManga[] => {
      const found = byId.get(chapter.mangaId);
      return found ? [{ ...chapter, manga: found }] : [];
    });
  }, [chapters.data, manga.data]);

  // State hanya berlaku selagi rak kosong: memuat ulang (berhasil atau gagal)
  // tidak menghapus yang sudah tampil.
  const isEmpty = items.length === 0;

  return {
    items,
    isLoading: isEmpty && (chapters.isFetching || manga.isFetching),
    isError: isEmpty && (chapters.isError || manga.isError),
    refresh: async () => {
      await chapters.refetch();
      // Daftar manga baru diambil sendiri; ini hanya untuk yang tadi gagal.
      if (manga.isError) {
        manga.refetch();
      }
    },
    onRetry: () => {
      if (chapters.isError) {
        chapters.refetch();
      } else {
        manga.refetch();
      }
    },
  };
}

/**
 * Isi rak "Continue reading" dan "For you" dari catatan baca (DECISIONS.md
 * #031). `popularIds` = isi rak "Most popular", supaya tidak diulang.
 */
export function useReadingShelves(popularIds: string[], isPopularLoading: boolean) {
  const history = useSelector((state: RootState) => state.library.history);
  const lastRead = useSelector((state: RootState) => state.library.lastRead);
  const bookmarkedIds = useSelector((state: RootState) => state.library.bookmarkedMangaIds);

  const ids = useMemo(
    () => continueReadingIds(history ?? {}, bookmarkedIds, Date.now()),
    [history, bookmarkedIds],
  );
  // Diurutkan supaya urutan baca yang berubah tidak memicu permintaan baru.
  const requestIds = useMemo(() => [...ids].sort(), [ids]);
  const read = useGetMangaByIdsQuery(requestIds, { skip: requestIds.length === 0 });
  const byId = useMemo(() => new Map(read.data?.map((manga) => [manga.id, manga])), [read.data]);

  const continueItems = ids.slice(0, CONTINUE_LIMIT).flatMap((mangaId) => {
    const manga = byId.get(mangaId);
    const entry = history?.[mangaId];
    if (!manga || !entry) {
      return [];
    }
    const position = lastRead?.[mangaId];
    // Situs resmi tidak punya nomor halaman.
    const hasPage = !entry.lastWasExternal && position?.chapterId === entry.chapterId;
    const details = [
      ...(entry.chapterLabel ? [entry.chapterLabel] : []),
      ...(hasPage ? [`Page ${position.page + 1}`] : []),
    ];
    return [{ manga, chapterId: entry.chapterId, details }];
  });

  const preferred = ids.flatMap((mangaId) => {
    const manga = byId.get(mangaId);
    const entry = history?.[mangaId];
    const isPreferred =
      entry &&
      readingStatus(entry, { now: Date.now(), isBookmarked: bookmarkedIds.includes(mangaId) }) ===
        'preferred';
    return manga && isPreferred ? [manga] : [];
  });
  const genres = favoriteGenres(preferred);
  const hasGenres = genres.length > 0;
  const recommended = useGetRecommendedMangaQuery(
    genres.map((genre) => genre.id),
    { skip: !hasGenres },
  );
  const candidates = hasGenres
    ? (recommended.data ?? []).filter(
        (manga) =>
          !history?.[manga.id] &&
          !bookmarkedIds.includes(manga.id) &&
          !popularIds.includes(manga.id),
      )
    : [];
  // Selagi Most popular belum datang, kandidatnya masih akan berubah.
  const readable = useGetMangaWithEnglishChaptersQuery(
    { mangaIds: candidates.map((manga) => manga.id), limit: FOR_YOU_LIMIT },
    { skip: candidates.length === 0 || isPopularLoading },
  );
  const forYouItems = candidates.filter((manga) => readable.data?.includes(manga.id));
  const isPickingForYou =
    recommended.isFetching || readable.isFetching || (candidates.length > 0 && isPopularLoading);

  // State hanya berlaku selagi rak kosong, seperti rak lain.
  const continueReading = {
    items: continueItems,
    isLoading: continueItems.length === 0 && read.isFetching,
    isError: continueItems.length === 0 && read.isError,
    onRetry: read.refetch,
  };
  const forYou = {
    items: forYouItems,
    genreNames: genres.map((genre) => genre.name),
    isLoading: forYouItems.length === 0 && isPickingForYou,
    isError: forYouItems.length === 0 && recommended.isError,
    onRetry: recommended.refetch,
  };

  return {
    continueReading: {
      ...continueReading,
      isVisible:
        continueItems.length > 0 || continueReading.isLoading || continueReading.isError,
    },
    forYou: {
      ...forYou,
      isVisible: hasGenres && (forYouItems.length > 0 || forYou.isLoading || forYou.isError),
    },
    refresh: async () => {
      // Permintaan yang dilewati tidak boleh di-`refetch`.
      if (read.isError) {
        read.refetch();
      }
      if (hasGenres) {
        await recommended.refetch();
      }
    },
  };
}
