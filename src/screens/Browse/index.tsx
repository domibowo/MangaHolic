import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useGetMangaTagsQuery, type MangaSort } from '../../api/mangadexApi';
import ChapterCard from '../../components/ChapterCard';
import ContinueCard from '../../components/ContinueCard';
import FilterDropdown from '../../components/FilterDropdown';
import MangaGrid from '../../components/MangaGrid';
import RankedCard from '../../components/RankedCard';
import Shelf from '../../components/Shelf';
import { useMangaSearch } from '../../hooks/useMangaSearch';
import type { BrowseStackScreenProps } from '../../navigation/types';
import type { MangaStatus } from '../../types/manga';
import { formatTimeAgo } from '../../utils/time';
import { useLatestChapters, useReadingShelves } from './Browse.hooks';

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

// Bukan "Popular": isinya akan mengulang rak "Most popular" di atasnya.
const DEFAULT_SORT: MangaSort = 'rating';
const POPULAR_COUNT = 10;

/** "Fantasy", "Fantasy and Action", "Fantasy, Action and Drama". */
const joinNames = (names: string[]) =>
  [names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean).join(' and ');

export default function BrowseScreen({ navigation }: BrowseStackScreenProps<'Browse'>) {
  const [genreIds, setGenreIds] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<MangaStatus[]>([]);
  const [sort, setSort] = useState<MangaSort>(DEFAULT_SORT);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data: tags, isError: hasTagsError, refetch: refetchTags } = useGetMangaTagsQuery();
  const genreOptions = useMemo(
    () =>
      (tags ?? [])
        .filter((tag) => tag.group === 'genre')
        .map((tag) => ({ id: tag.id, label: tag.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [tags],
  );

  const latest = useLatestChapters();
  const popular = useMangaSearch({ sort: 'followedCount' });
  const topManga = popular.data?.slice(0, POPULAR_COUNT) ?? [];
  const openManga = (mangaId: string) => navigation.navigate('MangaDetail', { mangaId });
  const { continueReading, forYou, refresh: refreshShelves } = useReadingShelves(
    topManga.map((manga) => manga.id),
    popular.isLoading,
  );

  const results = useMangaSearch({
    includedTags: genreIds.length > 0 ? genreIds : undefined,
    status: statuses.length > 0 ? statuses : undefined,
    sort,
  });

  async function refresh() {
    setIsRefreshing(true);
    // Tanpa daftar genre tombol filternya mati; sekalian dicoba lagi.
    if (hasTagsError) {
      refetchTags();
    }
    await Promise.all([
      latest.refresh(),
      popular.refresh(),
      results.refresh(),
      refreshShelves(),
    ]);
    setIsRefreshing(false);
  }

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
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        resetKey={`${sort}|${genreIds.join(',')}|${statuses.join(',')}`}
        onPressManga={openManga}
        emptyMessage={emptyMessage}
        ListHeaderComponent={
          <View>
            <Text className="px-md pb-sm pt-md font-heading text-heading-1 text-ink">
              Mangaholic
            </Text>
            {continueReading.isVisible ? (
              <Shelf
                title="Continue reading"
                testID="continue-shelf"
                height={96}
                isLoading={continueReading.isLoading}
                isError={continueReading.isError}
                isEmpty={false}
                onRetry={continueReading.onRetry}>
                {continueReading.items.map(({ manga, chapterId, details }) => (
                  <ContinueCard
                    key={manga.id}
                    title={manga.title}
                    coverUrl={manga.coverUrl}
                    details={details}
                    onPress={() =>
                      navigation.navigate('Reader', { mangaId: manga.id, chapterId })
                    }
                  />
                ))}
              </Shelf>
            ) : null}
            <Shelf
              title="New chapters"
              testID="new-chapters-shelf"
              height={152}
              isLoading={latest.isLoading}
              isError={latest.isError}
              isEmpty={latest.items.length === 0}
              onRetry={latest.onRetry}>
              {/* Kolom berisi dua kartu, supaya dua baris bergeser bersama. */}
              {latest.items.map((item, index) =>
                index % 2 === 0 ? (
                  <View key={item.mangaId} className="gap-xs">
                    {latest.items.slice(index, index + 2).map((entry) => (
                      <ChapterCard
                        key={entry.mangaId}
                        title={entry.manga.title}
                        coverUrl={entry.manga.coverUrl}
                        subtitle={`${entry.chapter ? `Ch. ${entry.chapter}` : 'Oneshot'} · ${formatTimeAgo(entry.readableAt)}`}
                        onPress={() => openManga(entry.mangaId)}
                      />
                    ))}
                  </View>
                ) : null,
              )}
            </Shelf>
            {forYou.isVisible ? (
              <Shelf
                title="For you"
                subtitle={`Because you read ${joinNames(forYou.genreNames)}`}
                testID="for-you-shelf"
                height={198}
                isLoading={forYou.isLoading}
                isError={forYou.isError}
                isEmpty={false}
                onRetry={forYou.onRetry}>
                {forYou.items.map((manga) => (
                  <RankedCard
                    key={manga.id}
                    title={manga.title}
                    coverUrl={manga.coverUrl}
                    onPress={() => openManga(manga.id)}
                  />
                ))}
              </Shelf>
            ) : null}
            <Shelf
              title="Most popular"
              testID="popular-shelf"
              height={198}
              isLoading={popular.isLoading}
              isError={popular.isError}
              isEmpty={topManga.length === 0}
              onRetry={popular.onRetry}>
              {topManga.map((manga, index) => (
                <RankedCard
                  key={manga.id}
                  rank={index + 1}
                  title={manga.title}
                  coverUrl={manga.coverUrl}
                  onPress={() => openManga(manga.id)}
                />
              ))}
            </Shelf>
            <Text className="px-md font-heading text-heading-2 text-ink">All manga</Text>
          </View>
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
              isActive={sort !== DEFAULT_SORT}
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
