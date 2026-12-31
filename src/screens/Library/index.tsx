import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import { useGetMangaByIdsQuery } from '../../api/mangadexApi';
import DownloadList from '../../components/DownloadList';
import FilterDropdown from '../../components/FilterDropdown';
import MangaGrid from '../../components/MangaGrid';
import { useChapterDownloads } from '../../hooks/useChapterDownloads';
import type { LibraryStackScreenProps } from '../../navigation/types';
import type { RootState } from '../../store';
import { setTheme, type ThemePreference } from '../../store/settingsSlice';
import { confirmRemoveDownload } from '../../utils/confirmRemoveDownload';

// Id MangaDex selalu UUID. Satu id yang bukan UUID (mis. sisa data dummy
// Milestone 1 di MMKV) bikin MangaDex menolak SELURUH request dengan 400.
const MANGA_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const THEME_OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const TABS = ['Bookmarks', 'Downloads'] as const;

export default function LibraryScreen({ navigation }: LibraryStackScreenProps<'Library'>) {
  const bookmarkedIds = useSelector((state: RootState) => state.library.bookmarkedMangaIds);
  // Bookmark terbaru tampil paling atas.
  const ids = useMemo(
    () => bookmarkedIds.filter((id) => MANGA_ID_PATTERN.test(id)).reverse(),
    [bookmarkedIds],
  );
  const hasBookmarks = ids.length > 0;
  const theme = useSelector((state: RootState) => state.settings.theme);
  const dispatch = useDispatch();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Bookmarks');
  const { downloaded, remove } = useChapterDownloads();

  const { data, isFetching, isError, refetch } = useGetMangaByIdsQuery(ids, {
    skip: !hasBookmarks,
  });

  // Disusun dari `ids`, bukan langsung dari `data`: selama request baru jalan,
  // `data` masih hasil lama (bisa berisi manga yang bookmark-nya sudah dihapus).
  const mangaList = useMemo(() => {
    const byId = new Map((data ?? []).map((manga) => [manga.id, manga]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }, [data, ids]);

  const header = (
    <View className="px-md pb-sm pt-md">
      <View className="flex-row items-center justify-between">
        <Text className="font-heading text-heading-1 text-ink">Library</Text>
        <FilterDropdown
          label="Theme"
          isActive={false}
          accessibilityLabel="Theme"
          closeLabel="Close theme options"
          panelTestID="theme-panel"
          options={THEME_OPTIONS}
          selectedIds={[theme]}
          onApply={([id]) => dispatch(setTheme(id as ThemePreference))}
        />
      </View>
      <View className="mt-sm flex-row gap-xs" accessibilityRole="tablist">
        {TABS.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityLabel={name}
            accessibilityState={{ selected: tab === name }}
            onPress={() => setTab(name)}
            className={`h-[44px] justify-center rounded-full border px-md ${
              tab === name ? 'border-ink bg-ink' : 'border-hairline-strong'
            }`}>
            <Text
              className={`font-sans-medium text-body-sm ${tab === name ? 'text-canvas' : 'text-ink'}`}>
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {tab === 'Downloads' ? (
        <DownloadList
          chapters={Object.values(downloaded)}
          ListHeaderComponent={header}
          onOpen={({ mangaId, chapterId }) => navigation.navigate('Reader', { mangaId, chapterId })}
          onRemove={({ chapterId, chapterLabel }) =>
            confirmRemoveDownload(chapterLabel, () => remove(chapterId))
          }
        />
      ) : (
        <MangaGrid
          data={mangaList}
          isLoading={hasBookmarks && isFetching && mangaList.length === 0}
          isError={hasBookmarks && isError}
          onRetry={refetch}
          onPressManga={(mangaId) => navigation.navigate('MangaDetail', { mangaId })}
          emptyMessage="No bookmarked manga yet"
          errorMessage="Couldn't load your library. Check your internet connection and try again."
          ListHeaderComponent={header}
        />
      )}
    </SafeAreaView>
  );
}
