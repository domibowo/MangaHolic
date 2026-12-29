import { useMemo } from 'react';

import { useGetLatestChaptersQuery, useGetMangaByIdsQuery } from '../../api/mangadexApi';
import type { LatestChapter, MangaListItem } from '../../types/manga';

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
