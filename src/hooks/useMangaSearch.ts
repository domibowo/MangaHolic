import { useMemo } from 'react';

import { useSearchMangaInfiniteQuery, type MangaSearchArgs } from '../api/mangadexApi';

/** Hasil `/manga` halaman demi halaman, dalam bentuk props untuk `MangaGrid`. */
export function useMangaSearch(args: MangaSearchArgs, options?: { skip?: boolean }) {
  const query = useSearchMangaInfiniteQuery(args, options);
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
  } = query;
  // Ada di hasil hook, tapi tidak di tipenya.
  const isFetchNextPageError =
    'isFetchNextPageError' in query && query.isFetchNextPageError === true;

  // Urutan "populer" bisa bergeser di antara dua request, jadi halaman
  // berikutnya bisa mengulang manga yang sudah ada.
  const mangaList = useMemo(() => {
    const items = data?.pages.flatMap((page) => page.items);
    return items && [...new Map(items.map((manga) => [manga.id, manga])).values()];
  }, [data]);


  return {
    data: mangaList,
    isLoading,
    // Gagal memuat halaman lanjutan atau memuat ulang tidak boleh menghapus
    // yang sudah tampil.
    isError: isError && !currentData,
    onRetry: refetch,
    /** Muat ulang dari halaman pertama saja; halaman lanjutan dibuang. */
    refresh: () => refetch({ refetchCachedPages: false }),
    onEndReached: () => {
      // Setelah gagal, tunggu tombol "Try again" supaya tidak dicoba terus.
      if (hasNextPage && !isFetching && !isFetchNextPageError) {
        fetchNextPage();
      }
    },
    isLoadingMore: isFetchingNextPage,
    hasLoadMoreError: isFetchNextPageError,
    onRetryLoadMore: () => {
      fetchNextPage();
    },
  };
}
