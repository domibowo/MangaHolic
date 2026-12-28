import { useMemo } from 'react';
import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';

import { useGetMangaByIdsQuery } from '../../api/mangadexApi';
import MangaGrid from '../../components/MangaGrid';
import type { LibraryStackScreenProps } from '../../navigation/types';
import type { RootState } from '../../store';

// Id MangaDex selalu UUID. Satu id yang bukan UUID (mis. sisa data dummy
// Milestone 1 di MMKV) bikin MangaDex menolak SELURUH request dengan 400.
const MANGA_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function LibraryScreen({ navigation }: LibraryStackScreenProps<'Library'>) {
  const bookmarkedIds = useSelector((state: RootState) => state.library.bookmarkedMangaIds);
  // Bookmark terbaru tampil paling atas.
  const ids = useMemo(
    () => bookmarkedIds.filter((id) => MANGA_ID_PATTERN.test(id)).reverse(),
    [bookmarkedIds],
  );
  const hasBookmarks = ids.length > 0;

  const { data, isFetching, isError, refetch } = useGetMangaByIdsQuery(ids, {
    skip: !hasBookmarks,
  });

  // Disusun dari `ids`, bukan langsung dari `data`: selama request baru jalan,
  // `data` masih hasil lama (bisa berisi manga yang bookmark-nya sudah dihapus).
  const mangaList = useMemo(() => {
    const byId = new Map((data ?? []).map((manga) => [manga.id, manga]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }, [data, ids]);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <MangaGrid
        data={mangaList}
        isLoading={hasBookmarks && isFetching && mangaList.length === 0}
        isError={hasBookmarks && isError}
        onRetry={refetch}
        onPressManga={(mangaId) => navigation.navigate('MangaDetail', { mangaId })}
        emptyMessage="No bookmarked manga yet"
        errorMessage="Couldn't load your library. Check your internet connection and try again."
        ListHeaderComponent={
          <Text className="px-md pb-sm pt-md font-heading text-heading-1 text-ink">Library</Text>
        }
      />
    </SafeAreaView>
  );
}
