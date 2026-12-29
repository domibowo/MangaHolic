import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useGetMangaTagsQuery } from '../../api/mangadexApi';
import GenreDropdown from '../../components/GenreDropdown';
import MangaGrid from '../../components/MangaGrid';
import { useMangaSearch } from '../../hooks/useMangaSearch';
import type { BrowseStackScreenProps } from '../../navigation/types';

export default function BrowseScreen({ navigation }: BrowseStackScreenProps<'Browse'>) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: tags } = useGetMangaTagsQuery();
  const genres = useMemo(
    () =>
      (tags ?? [])
        .filter((tag) => tag.group === 'genre')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [tags],
  );

  const results = useMangaSearch({
    includedTags: selectedIds.length > 0 ? selectedIds : undefined,
  });

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <MangaGrid
        {...results}
        resetKey={selectedIds.join(',') || 'all'}
        onPressManga={(mangaId) => navigation.navigate('MangaDetail', { mangaId })}
        emptyMessage={
          selectedIds.length > 1
            ? 'No manga has all of these genres.'
            : 'No manga in this genre.'
        }
        ListHeaderComponent={
          <Text className="px-md pb-sm pt-md font-heading text-heading-1 text-ink">
            Mangaholic
          </Text>
        }
        stickyContent={
          <View className="border-b border-hairline bg-canvas px-md py-xs">
            <GenreDropdown genres={genres} selectedIds={selectedIds} onApply={setSelectedIds} />
          </View>
        }
      />
    </SafeAreaView>
  );
}
