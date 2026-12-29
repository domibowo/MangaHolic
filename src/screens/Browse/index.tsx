import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useGetMangaTagsQuery, type MangaSort } from '../../api/mangadexApi';
import FilterDropdown from '../../components/FilterDropdown';
import MangaGrid from '../../components/MangaGrid';
import { useMangaSearch } from '../../hooks/useMangaSearch';
import type { BrowseStackScreenProps } from '../../navigation/types';
import type { MangaStatus } from '../../types/manga';

const STATUS_OPTIONS: Array<{ id: MangaStatus; label: string }> = [
  { id: 'ongoing', label: 'Ongoing' },
  { id: 'completed', label: 'Completed' },
  { id: 'hiatus', label: 'Hiatus' },
  { id: 'cancelled', label: 'Cancelled' },
];

const SORT_OPTIONS: Array<{ id: MangaSort; label: string }> = [
  { id: 'followedCount', label: 'Popular' },
  { id: 'rating', label: 'Top rated' },
  { id: 'latestUploadedChapter', label: 'Updated' },
  { id: 'createdAt', label: 'Newest' },
];

export default function BrowseScreen({ navigation }: BrowseStackScreenProps<'Browse'>) {
  const [genreIds, setGenreIds] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<MangaStatus[]>([]);
  const [sort, setSort] = useState<MangaSort>('followedCount');

  const { data: tags } = useGetMangaTagsQuery();
  const genreOptions = useMemo(
    () =>
      (tags ?? [])
        .filter((tag) => tag.group === 'genre')
        .map((tag) => ({ id: tag.id, label: tag.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [tags],
  );

  const results = useMangaSearch({
    includedTags: genreIds.length > 0 ? genreIds : undefined,
    status: statuses.length > 0 ? statuses : undefined,
    sort,
  });

  let emptyMessage = 'No manga in this genre.';
  if (statuses.length > 0) {
    emptyMessage = 'No manga matches these filters.';
  } else if (genreIds.length > 1) {
    emptyMessage = 'No manga has all of these genres.';
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <MangaGrid
        {...results}
        resetKey={`${sort}|${genreIds.join(',')}|${statuses.join(',')}`}
        onPressManga={(mangaId) => navigation.navigate('MangaDetail', { mangaId })}
        emptyMessage={emptyMessage}
        ListHeaderComponent={
          <Text className="px-md pb-sm pt-md font-heading text-heading-1 text-ink">
            Mangaholic
          </Text>
        }
        stickyContent={
          <View className="flex-row flex-wrap gap-xs border-b border-hairline bg-canvas px-md py-xs">
            <FilterDropdown
              multiple
              label={genreIds.length > 0 ? `Genre (${genreIds.length})` : 'Genre'}
              isActive={genreIds.length > 0}
              accessibilityLabel="Filter by genre"
              closeLabel="Close genre filter"
              panelTestID="genre-panel"
              options={genreOptions}
              selectedIds={genreIds}
              onApply={setGenreIds}
            />
            <FilterDropdown
              multiple
              label={statuses.length > 0 ? `Status (${statuses.length})` : 'Status'}
              isActive={statuses.length > 0}
              accessibilityLabel="Filter by status"
              closeLabel="Close status filter"
              panelTestID="status-panel"
              options={STATUS_OPTIONS}
              selectedIds={statuses}
              onApply={(ids) => setStatuses(ids as MangaStatus[])}
            />
            <FilterDropdown
              label={SORT_OPTIONS.find((option) => option.id === sort)!.label}
              isActive={sort !== 'followedCount'}
              accessibilityLabel="Sort by"
              closeLabel="Close sort menu"
              panelTestID="sort-panel"
              options={SORT_OPTIONS}
              selectedIds={[sort]}
              onApply={([id]) => setSort(id as MangaSort)}
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}
