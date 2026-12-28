import { useMemo } from 'react';

import { useSearchMangaInfiniteQuery, type MangaSearchArgs } from '../api/mangadexApi';

/** Hasil `/manga` halaman demi halaman, dalam bentuk props untuk `MangaGrid`. */
export function useMangaSearch(args: MangaSearchArgs, options?: { skip?: boolean }) {
  const {
    data,
    currentData,
    isLoading,
    isError,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useSearchMangaInfiniteQuery(args, options);

  // Urutan "populer" bisa bergeser di antara dua request, jadi halaman
  // berikutnya bisa mengulang manga yang sudah ada.
  const mangaList = useMemo(() => {
    const items = data?.pages.flatMap((page) => page.items);
    return items && [...new Map(items.map((manga) => [manga.id, manga])).values()];
  }, [data]);

  // Error padahal hasil untuk pencarian ini sudah ada = halaman lanjutan gagal.
  const hasLoadMoreError = isError && Boolean(currentData);

  return {
    data: mangaList,
    isLoading,
    // Gagal memuat halaman lanjutan tidak boleh menghapus yang sudah tampil.
    isError: isError && !hasLoadMoreError,
    onRetry: refetch,
    onEndReached: () => {
      // Setelah gagal, tunggu tombol "Try again" supaya tidak dicoba terus.
      if (hasNextPage && !isFetching && !hasLoadMoreError) {
        fetchNextPage();
      }
    },
    isLoadingMore: isFetchingNextPage,
    hasLoadMoreError,
    onRetryLoadMore: () => {
      fetchNextPage();
    },
  };
}
