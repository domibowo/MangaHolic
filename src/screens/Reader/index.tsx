import { ArrowLeft, Eye, GalleryHorizontal, GalleryVertical } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import type { ListViewToken } from 'react-native';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StatusBar,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useDispatch, useSelector } from 'react-redux';

import { localPageUri } from '../../api/chapterStorage';
import {
  useGetAtHomeServerQuery,
  useGetChapterQuery,
  useGetMangaAggregateQuery,
} from '../../api/mangadexApi';
import Button from '../../components/Button';
import ChapterNav from '../../components/ChapterNav';
import ReaderPage from '../../components/ReaderPage';
import ReadingTint from '../../components/ReadingTint';
import TintSlider from '../../components/TintSlider';
import type { DetailStackScreenProps, ReaderMode } from '../../navigation/types';
import type { RootState } from '../../store';
import { recordReading, saveReadingPosition } from '../../store/librarySlice';
import {
  DEFAULT_TINT_STRENGTH,
  setReadingTintStrength,
  toggleReadingTint,
} from '../../store/settingsSlice';
import { adjacentChapters, flattenChapters } from '../../utils/chapters';
import { isSameSite } from '../../utils/isSameSite';

// Kebijakan API MangaDex: wajib kredit MangaDex dan grup scanlation di tempat
// chapter dibaca.
function creditLabel(scanlationGroups: string[]) {
  return scanlationGroups.length > 0
    ? `Scan: ${scanlationGroups.join(', ')} · via MangaDex`
    : 'via MangaDex';
}

function ReaderContent({ navigation, route }: DetailStackScreenProps<'Reader'>) {
  const { mangaId, chapterId } = route.params;
  const { width, height } = useWindowDimensions();
  const dispatch = useDispatch();
  const lastRead = useSelector((state: RootState) => state.library.lastRead?.[mangaId]);
  const isTinted = useSelector((state: RootState) => Boolean(state.settings.readingTint));
  const tintStrength = useSelector(
    (state: RootState) => state.settings.readingTintStrength ?? DEFAULT_TINT_STRENGTH,
  );

  const [chromeVisible, setChromeVisible] = useState(true);
  const [mode, setMode] = useState<ReaderMode>(route.params.mode ?? 'paged');
  // Halaman tempat daftar mulai: posisi tersimpan, lalu halaman aktif setiap
  // kali mode baca diganti.
  const [startPage, setStartPage] = useState(() =>
    lastRead?.chapterId === chapterId ? lastRead.page : 0,
  );
  const [currentPage, setCurrentPage] = useState(startPage);
  // Halaman terjauh yang sempat tampil; di mode scroll halaman terakhir bisa
  // terlihat tanpa menjadi halaman yang teratas.
  const [furthestPage, setFurthestPage] = useState(startPage);
  const [attempt, setAttempt] = useState(0);
  // Selama halaman diperbesar, geseran dipakai untuk melihat-lihat halaman itu.
  const [isZoomed, setIsZoomed] = useState(false);

  // Chapter bisa di-simulpub resmi (mis. MangaPlus) — datanya tidak
  // di-host MangaDex, jadi harus dibuka via link eksternal, bukan
  // di-fetch lewat /at-home/server (akan 404). Ditemukan saat smoke test
  // Milestone 2 — lihat AGENTS.md § api/ & TODO.md Milestone 2.
  const saved = useSelector((state: RootState) => state.downloads.chapters[chapterId]);
  const downloads = useSelector((state: RootState) => state.downloads.chapters);
  const {
    data: chapterMeta,
    isLoading: isChapterLoading,
    refetch: refetchChapter,
  } = useGetChapterQuery(chapterId, { skip: Boolean(saved) });
  const externalUrl = chapterMeta?.externalUrl ?? null;
  const {
    data: pages,
    isLoading: isPagesLoading,
    refetch: refetchPages,
    // Baru fetch halaman setelah data chapter ada dan terbukti bukan eksternal.
  } = useGetAtHomeServerQuery(chapterId, {
    skip: Boolean(saved) || !chapterMeta || Boolean(externalUrl),
  });
  // Chapter tersimpan dibaca dari file, tanpa internet.
  const pageUrls = saved ? saved.files.map(localPageUri) : pages?.pageUrls;
  const scanlationGroups = saved?.scanlationGroups ?? chapterMeta?.scanlationGroups ?? [];

  const { data: volumes } = useGetMangaAggregateQuery({ mangaId });
  // Tanpa daftar chapter (offline), tetangganya diambil dari yang tersimpan.
  const chapterRows = volumes
    ? flattenChapters(volumes)
    : Object.values(downloads)
        .filter((chapter) => chapter.mangaId === mangaId)
        .sort((a, b) => b.chapterNumber - a.chapterNumber)
        .map((chapter) => ({
          id: chapter.chapterId,
          otherIds: [],
          label: chapter.chapterLabel,
          isUnavailable: false,
          number: chapter.chapterNumber,
        }));
  const { current, previous, next } = adjacentChapters(chapterRows, chapterId);
  // `replace`: state halaman mulai bersih, dan tombol back tetap ke detail.
  const openChapter = (id: string) =>
    navigation.replace('Reader', {
      mangaId,
      chapterId: id,
      mode: mode === 'scroll' ? mode : undefined,
    });
  const chapterLabel = current?.label ?? saved?.chapterLabel;
  const chapterNav = (
    <ChapterNav
      label={chapterLabel}
      onPrevious={previous && (() => openChapter(previous.id))}
      onNext={next && (() => openChapter(next.id))}
    />
  );

  const isReadable = Boolean(externalUrl) || Boolean(pageUrls?.length);
  useEffect(() => {
    if (isReadable) {
      dispatch(saveReadingPosition({ mangaId, chapterId, page: currentPage }));
    }
  }, [dispatch, isReadable, mangaId, chapterId, currentPage]);

  const isExternal = Boolean(externalUrl);
  const pageCount = pageUrls?.length ?? 0;
  const isFinished = !isExternal && pageCount > 0 && furthestPage >= pageCount - 1;
  const chapterCount = volumes ? chapterRows.length : undefined;
  // Catatan untuk Continue reading dan For you (DECISIONS.md #031).
  useEffect(() => {
    if (isReadable) {
      dispatch(
        recordReading({
          mangaId,
          chapterId,
          at: Date.now(),
          chapterLabel,
          chapterCount,
          finished: isFinished,
          external: isExternal,
        }),
      );
    }
  }, [
    dispatch,
    isReadable,
    mangaId,
    chapterId,
    chapterLabel,
    chapterCount,
    isFinished,
    isExternal,
  ]);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const firstVisible = viewableItems[0]?.index;
    const lastVisible = viewableItems[viewableItems.length - 1]?.index;
    if (firstVisible != null) {
      setCurrentPage(firstVisible);
    }
    if (lastVisible != null) {
      setFurthestPage((furthest) => Math.max(furthest, lastVisible));
    }
  }).current;

  if (isChapterLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-black">
        <ActivityIndicator color="#f7f5f2" />
      </View>
    );
  }

  if (externalUrl) {
    // Chapter di-simulpub resmi — tidak ada halaman untuk dirender native,
    // tapi tetap dibuka di dalam app lewat WebView (bukan Linking.openURL
    // yang lempar ke Chrome) supaya user tidak keluar dari Mangaholic.
    return (
      <View className="flex-1 bg-black">
        <SafeAreaView edges={['top']} className="flex-row items-center px-md py-xs">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            className="h-11 w-11 items-center justify-center rounded-full bg-black/60">
            <ArrowLeft color="#f7f5f2" size={20} />
          </Pressable>
          <Text className="ml-sm flex-1 font-sans text-caption text-on-dark" numberOfLines={2}>
            {creditLabel(scanlationGroups)}
          </Text>
        </SafeAreaView>
        <WebView
          source={{ uri: externalUrl }}
          className="flex-1"
          setSupportMultipleWindows={false}
          // Situs pembaca resmi (tappytoon, webnovel, dst.) kadang menyisipkan
          // skrip iklan yang mem-force-redirect browser mobile ke situs spam
          // (terjadi juga di Chrome biasa, lihat TODO.md). Navigasi dibatasi
          // ke situs `externalUrl`.
          onShouldStartLoadWithRequest={(request) => isSameSite(request.url, externalUrl)}
        />
        <SafeAreaView edges={['bottom']} className="items-center py-xs">
          {chapterNav}
        </SafeAreaView>
      </View>
    );
  }

  if (isPagesLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-black">
        <ActivityIndicator color="#f7f5f2" />
      </View>
    );
  }

  // Data yang sudah ada tetap dipakai walau permintaan ulangnya gagal.
  if (!pageUrls?.length || (!saved && !chapterMeta)) {
    return (
      <View className="flex-1 items-center justify-center bg-black px-lg">
        <Text className="text-center font-sans text-body-md text-on-dark">
          Couldn't load the chapter pages.
        </Text>
        <Button
          label="Try again"
          onPress={() => (chapterMeta ? refetchPages() : refetchChapter())}
          className="mt-md"
        />
        <Button
          label="Go back"
          variant="secondary"
          onPress={() => navigation.goBack()}
          className="mt-sm bg-surface"
        />
        {/* Tetap bisa kembali: tombol chapter mengganti layar, bukan menumpuk. */}
        <SafeAreaView edges={['bottom']} className="absolute inset-x-0 bottom-0 items-center py-xs">
          {chapterNav}
        </SafeAreaView>
      </View>
    );
  }

  const initialPage = Math.min(startPage, pageUrls.length - 1);
  const pageHeight = mode === 'paged' ? height : width * 1.5;
  const pageLength = mode === 'paged' ? width : pageHeight;

  // `Pressable` untuk toggle chrome SENGAJA ditaruh di dalam `renderItem`
  // (anak dari FlatList), BUKAN membungkus seluruh FlatList. Membungkus
  // FlatList di dalam Pressable menyebabkan Pressable induk merebut
  // responder sentuh sebelum FlatList sempat mendeteksi gestur horizontal
  // swipe/pagingEnabled — bug ini ditemukan lewat laporan user (paging
  // sama sekali tidak jalan di iOS maupun Android walau page indicator
  // benar). Pola item-level Pressable ini standar & sudah teruji luas:
  // ScrollView sebagai ancestor Touchable anaknya, bukan sebaliknya.
  const toggleChrome = () => setChromeVisible((visible) => !visible);

  return (
    <View className="flex-1 bg-black">
      <StatusBar hidden={!chromeVisible} />

      <FlatList
        // Daftar dibuat ulang saat mode diganti, supaya mulai di halaman yang sama.
        key={mode}
        data={pageUrls}
        keyExtractor={(url, index) => `${index}-${url}`}
        horizontal={mode === 'paged'}
        pagingEnabled={mode === 'paged'}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialPage}
        getItemLayout={(_, index) => ({ length: pageLength, offset: pageLength * index, index })}
        extraData={attempt}
        scrollEnabled={!isZoomed}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        renderItem={({ item, index }) => (
          <ReaderPage
            testID={`page-${index}`}
            label={`Page ${index + 1} of ${pageUrls.length}`}
            onZoomChange={mode === 'paged' ? setIsZoomed : undefined}
            uri={item}
            width={width}
            height={pageHeight}
            onPress={toggleChrome}
            attempt={attempt}
            onRetry={() => {
              setAttempt((value) => value + 1);
              // Kebijakan MangaDex: gambar gagal dimuat, minta server baru.
              if (!saved) {
                refetchPages();
              }
            }}
          />
        )}
      />

      {/* Di bawah toolbar, supaya tombol-tombolnya tidak ikut diwarnai. */}
      {isTinted ? <ReadingTint strength={tintStrength} /> : null}

      {chromeVisible ? (
        // SafeAreaView, bukan padding tetap: tinggi notch/Dynamic Island beda
        // tiap device.
        <SafeAreaView
          edges={['top']}
          pointerEvents="box-none"
          className="absolute inset-x-0 top-0">
          <View
            pointerEvents="box-none"
            className="flex-row items-center justify-between px-md pt-xs">
            <View pointerEvents="box-none" className="w-[85px] items-start">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => navigation.goBack()}
                hitSlop={16}
                className="h-11 w-11 items-center justify-center rounded-full bg-black/60">
                <ArrowLeft color="#f7f5f2" size={20} />
              </Pressable>
            </View>
            <View className="rounded-full bg-black/60 px-md py-xxs">
              <Text className="font-sans-medium text-caption text-on-dark">
                {currentPage + 1} / {pageUrls.length}
              </Text>
            </View>
            <View pointerEvents="box-none" className="w-[85px] flex-row justify-end gap-xs">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Warm reading mode"
                accessibilityState={{ selected: isTinted }}
                onPress={() => dispatch(toggleReadingTint())}
                hitSlop={4}
                className={`h-11 w-11 items-center justify-center rounded-full ${
                  isTinted ? 'bg-brand-yellow' : 'bg-black/60'
                }`}>
                <Eye color={isTinted ? '#211f1c' : '#f7f5f2'} size={20} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Switch reading mode"
                onPress={() => {
                  setStartPage(currentPage);
                  setIsZoomed(false);
                  setMode(mode === 'paged' ? 'scroll' : 'paged');
                }}
                hitSlop={16}
                className="h-11 w-11 items-center justify-center rounded-full bg-black/60">
                {mode === 'paged' ? (
                  <GalleryVertical color="#f7f5f2" size={20} />
                ) : (
                  <GalleryHorizontal color="#f7f5f2" size={20} />
                )}
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      ) : null}

      {chromeVisible ? (
        <SafeAreaView
          edges={['bottom']}
          pointerEvents="box-none"
          className="absolute inset-x-0 bottom-0 items-center px-md">
          {isTinted ? (
            <TintSlider
              value={tintStrength}
              onChange={(value) => dispatch(setReadingTintStrength(value))}
            />
          ) : null}
          {chapterNav}
          <View pointerEvents="none" className="my-xs rounded-full bg-black/60 px-md py-xxs">
            <Text className="text-center font-sans text-caption text-on-dark" numberOfLines={2}>
              {creditLabel(scanlationGroups)}
            </Text>
          </View>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

export default function ReaderScreen(props: DetailStackScreenProps<'Reader'>) {
  return (
    <>
      {/* Semua tampilan Reader berlatar hitam, jadi ikon status barnya terang. */}
      <StatusBar barStyle="light-content" />
      <ReaderContent {...props} />
    </>
  );
}
