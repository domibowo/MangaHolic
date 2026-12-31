import { ArrowLeft, ArrowUpDown, Bookmark } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Linking,
  Pressable,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';

import {
  useGetChapterDatesQuery,
  useGetMangaAggregateQuery,
  useGetMangaDetailQuery,
} from '../../api/mangadexApi';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import Chip, { type ChipTone } from '../../components/Chip';
import DescriptionText from '../../components/DescriptionText';
import Notice from '../../components/Notice';
import type { DetailStackScreenProps } from '../../navigation/types';
import { addBookmark, removeBookmark } from '../../store/librarySlice';
import type { RootState } from '../../store';
import { findChapter, flattenChapters, type ChapterRow } from '../../utils/chapters';
import { formatReleaseDate } from '../../utils/time';

const HERO_HEIGHT = 320;
const COMPACT_BAR_HEIGHT = 56;
// Jarak di bawah chapter terakhir, di luar inset bawah perangkat.
const LIST_END_SPACE = 32;
// Alas terang di belakang status bar: ikonnya gelap, cover bisa gelap juga.
const STATUS_BAR_FADE =
  'linear-gradient(to bottom, rgba(255,255,255,0.9), rgba(255,255,255,0.65) 60%, rgba(255,255,255,0))';
const STATUS_BAR_FADE_TAIL = 16;
const CHIP_TONES: ChipTone[] = ['teal', 'coral', 'rose', 'sky'];

export default function MangaDetailScreen({
  navigation,
  route,
}: DetailStackScreenProps<'MangaDetail'>) {
  const { mangaId } = route.params;
  const dispatch = useDispatch();
  const isBookmarked = useSelector((state: RootState) =>
    state.library.bookmarkedMangaIds.includes(mangaId),
  );

  const {
    data: manga,
    isFetching: isMangaFetching,
    refetch: refetchManga,
  } = useGetMangaDetailQuery(mangaId);
  const {
    data: volumes,
    isError: isChaptersError,
    isFetching: isChaptersFetching,
    refetch: refetchChapters,
  } = useGetMangaAggregateQuery({ mangaId });
  // Menyusul; daftar chapternya tidak menunggu tanggal.
  const {
    data: dates,
    isError: isDatesError,
    refetch: refetchDates,
  } = useGetChapterDatesQuery(mangaId);
  const [isOldestFirst, setIsOldestFirst] = useState(false);
  const newestFirst = useMemo(() => flattenChapters(volumes ?? []), [volumes]);
  const lastRead = useSelector((state: RootState) => state.library.lastRead?.[mangaId]);
  const lastReadLabel = lastRead && findChapter(newestFirst, lastRead.chapterId)?.label;
  // Penulis yang juga menggambar cukup disebut sekali.
  const creators = manga
    ? [...new Set([...manga.authors, ...manga.artists].map((person) => person.name))].join(', ')
    : '';
  const chapters = useMemo(
    () => (isOldestFirst ? [...newestFirst].reverse() : newestFirst),
    [isOldestFirst, newestFirst],
  );

  const scrollY = useRef(new Animated.Value(0)).current;
  const { top: insetTop, bottom: insetBottom } = useSafeAreaInsets();
  // Header muncul sekaligus (tanpa fade) saat sisa cover sudah setinggi header.
  // Fade sejak awal scroll membuat cover tembus di belakang judul.
  const compactBarStart = HERO_HEIGHT - insetTop - COMPACT_BAR_HEIGHT;
  const compactBarOpacity = scrollY.interpolate({
    inputRange: [compactBarStart - 1, compactBarStart],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  function retryChapters() {
    refetchChapters();
    // Biasanya gagal bersamaan; tanggalnya tidak punya tombol sendiri.
    if (isDatesError) {
      refetchDates();
    }
  }

  function retryAll() {
    refetchManga();
    if (isChaptersError) {
      retryChapters();
    }
  }

  function openLink(url: string) {
    // Tidak ada yang bisa dilakukan kalau perangkat menolak membukanya.
    Linking.openURL(url).catch(() => {});
  }

  function toggleBookmark() {
    dispatch(isBookmarked ? removeBookmark(mangaId) : addBookmark(mangaId));
  }

  return (
    <View className="flex-1 bg-canvas">
      <Animated.FlatList
        data={chapters}
        keyExtractor={(item: ChapterRow) => item.id}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: false,
        })}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insetBottom + LIST_END_SPACE }}
        ListHeaderComponent={
          <View>
            <View style={{ height: HERO_HEIGHT }} className="bg-surface-soft">
              {manga?.coverUrl ? (
                <Image
                  source={{ uri: manga.coverUrl }}
                  className="h-full w-full"
                  resizeMode="cover"
                />
              ) : null}
            </View>

            <View className="px-md pt-md">
              {!manga ? (
                isMangaFetching ? (
                  <Text className="font-sans text-body-md text-ink-muted">Loading...</Text>
                ) : (
                  <Notice message="Couldn't load manga details." onRetry={retryAll} />
                )
              ) : (
                <>
                  <View className="flex-row flex-wrap items-center gap-xs">
                    <Text className="font-heading text-heading-1 text-ink">{manga.title}</Text>
                    <Badge label={manga.status} variant={manga.status} />
                  </View>

                  {creators ? (
                    <Text className="mt-xxs font-sans text-body-sm text-ink-muted">{creators}</Text>
                  ) : null}

                  {manga.tags.length > 0 ? (
                    <View className="mt-sm flex-row flex-wrap gap-xs">
                      {manga.tags.map((tag, index) => (
                        <Chip key={tag.id} label={tag.name} tone={CHIP_TONES[index % CHIP_TONES.length]} />
                      ))}
                    </View>
                  ) : null}

                  {manga.description ? (
                    <DescriptionText
                      markdown={manga.description}
                      onPressLink={openLink}
                      className="mt-md"
                    />
                  ) : null}

                  {lastRead ? (
                    <Button
                      label={lastReadLabel ? `Continue ${lastReadLabel}` : 'Continue reading'}
                      onPress={() =>
                        navigation.navigate('Reader', { mangaId, chapterId: lastRead.chapterId })
                      }
                      className="mt-lg"
                    />
                  ) : null}

                  <View className="mt-lg flex-row items-center justify-between">
                    <Text className="font-sans-semibold text-title text-ink">Chapter</Text>
                    {chapters.length > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setIsOldestFirst((current) => !current)}
                        hitSlop={8}
                        className="flex-row items-center gap-xxs rounded-full border border-hairline bg-surface px-sm py-xxs active:bg-surface-soft">
                        <ArrowUpDown color="#211f1c" size={14} />
                        <Text className="font-sans-medium text-caption text-ink">
                          {isOldestFirst ? 'Oldest first' : 'Newest first'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {!volumes ? (
                    isChaptersFetching ? (
                      <ActivityIndicator color="#211f1c" className="py-lg" />
                    ) : (
                      <Notice message="Couldn't load chapters." onRetry={retryChapters} />
                    )
                  ) : chapters.length === 0 ? (
                    <Notice message="No English chapters yet." />
                  ) : null}
                </>
              )}
            </View>
          </View>
        }
        renderItem={({ item }: { item: ChapterRow }) => (
          <Pressable
            disabled={item.isUnavailable}
            onPress={() => navigation.navigate('Reader', { mangaId, chapterId: item.id })}
            className="flex-row items-center justify-between border-b border-hairline px-md py-sm active:bg-surface-soft">
            <Text
              className={`font-sans text-body-md ${item.isUnavailable ? 'text-ink-faint' : 'text-ink'}`}>
              {item.label}
            </Text>
            {item.isUnavailable ? (
              <Text className="font-sans text-body-sm text-ink-faint">Unavailable</Text>
            ) : dates?.[item.id] ? (
              <Text className="font-sans text-body-sm text-ink-muted">
                {formatReleaseDate(dates[item.id])}
              </Text>
            ) : null}
          </Pressable>
        )}
      />

      <View
        testID="status-bar-fade"
        pointerEvents="none"
        className="absolute left-0 right-0 top-0"
        style={{ height: insetTop + STATUS_BAR_FADE_TAIL, backgroundImage: STATUS_BAR_FADE }}
      />

      <Animated.View
        style={{ opacity: compactBarOpacity }}
        className="absolute left-0 right-0 top-0 border-b border-hairline bg-canvas-elevated">
        <SafeAreaView edges={['top']}>
          <View
            style={{ height: COMPACT_BAR_HEIGHT }}
            className="flex-row items-center justify-center px-[56px]">
            <Text
              className="text-center font-heading text-heading-3 text-ink"
              numberOfLines={1}>
              {manga?.title ?? ''}
            </Text>
          </View>
        </SafeAreaView>
      </Animated.View>

      <SafeAreaView edges={['top']} className="absolute left-0 right-0 top-0">
        <View className="flex-row items-center justify-between px-md pt-xs">
          <Pressable
            onPress={() => navigation.goBack()}
            className="h-10 w-10 items-center justify-center rounded-full bg-surface">
            <ArrowLeft color="#211f1c" size={20} />
          </Pressable>
          <Pressable
            onPress={toggleBookmark}
            className="h-10 w-10 items-center justify-center rounded-full bg-surface">
            <Bookmark
              color="#211f1c"
              size={20}
              fill={isBookmarked ? '#ffd02f' : 'none'}
            />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
