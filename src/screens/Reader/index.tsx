import { ArrowLeft, GalleryHorizontal, GalleryVertical } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type { ListViewToken } from 'react-native';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StatusBar,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { useGetAtHomeServerQuery, useGetChapterQuery } from '../../api/mangadexApi';
import Button from '../../components/Button';
import type { DetailStackScreenProps } from '../../navigation/types';
import { isSameSite } from '../../utils/isSameSite';

type ReaderMode = 'paged' | 'scroll';

// Kebijakan API MangaDex: wajib kredit MangaDex dan grup scanlation di tempat
// chapter dibaca.
function creditLabel(scanlationGroups: string[]) {
  return scanlationGroups.length > 0
    ? `Scan: ${scanlationGroups.join(', ')} · via MangaDex`
    : 'via MangaDex';
}

export default function ReaderScreen({ navigation, route }: DetailStackScreenProps<'Reader'>) {
  const { chapterId } = route.params;
  const { width, height } = useWindowDimensions();

  const [chromeVisible, setChromeVisible] = useState(true);
  const [mode, setMode] = useState<ReaderMode>('paged');
  const [currentPage, setCurrentPage] = useState(0);

  // Chapter bisa di-simulpub resmi (mis. MangaPlus) — datanya tidak
  // di-host MangaDex, jadi harus dibuka via link eksternal, bukan
  // di-fetch lewat /at-home/server (akan 404). Ditemukan saat smoke test
  // Milestone 2 — lihat AGENTS.md § api/ & TODO.md Milestone 2.
  const {
    data: chapterMeta,
    isLoading: isChapterLoading,
    isError: isChapterError,
  } = useGetChapterQuery(chapterId);
  const externalUrl = chapterMeta?.externalUrl ?? null;
  const {
    data: pages,
    isLoading: isPagesLoading,
    isError: isPagesError,
    // Baru fetch halaman setelah data chapter ada dan terbukti bukan eksternal.
  } = useGetAtHomeServerQuery(chapterId, { skip: !chapterMeta || Boolean(externalUrl) });

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const firstVisible = viewableItems[0]?.index;
    if (firstVisible != null) {
      setCurrentPage(firstVisible);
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
            onPress={() => navigation.goBack()}
            className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
            <ArrowLeft color="#f7f5f2" size={20} />
          </Pressable>
          <Text className="ml-sm flex-1 font-sans text-caption text-on-dark" numberOfLines={2}>
            {creditLabel(chapterMeta?.scanlationGroups ?? [])}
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

  if (isChapterError || isPagesError || !pages || pages.pageUrls.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-black px-lg">
        <Text className="text-center font-sans text-body-md text-on-dark">
          Couldn't load the chapter pages.
        </Text>
        <Button
          label="Go back"
          variant="ghost"
          onPress={() => navigation.goBack()}
          className="mt-sm"
        />
      </View>
    );
  }

  const pageUrls = pages.pageUrls;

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

      {mode === 'paged' ? (
        <FlatList
          data={pageUrls}
          keyExtractor={(url, index) => `${index}-${url}`}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          renderItem={({ item }) => (
            <Pressable onPress={toggleChrome} style={{ width, height }}>
              <Image source={{ uri: item }} style={{ width, height }} resizeMode="contain" />
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          data={pageUrls}
          keyExtractor={(url, index) => `${index}-${url}`}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          renderItem={({ item }) => (
            <Pressable onPress={toggleChrome}>
              <Image
                source={{ uri: item }}
                style={{ width }}
                className="aspect-[2/3]"
                resizeMode="contain"
              />
            </Pressable>
          )}
        />
      )}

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
            <Pressable
              onPress={() => navigation.goBack()}
              hitSlop={16}
              className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
              <ArrowLeft color="#f7f5f2" size={20} />
            </Pressable>
            <View className="rounded-full bg-black/60 px-md py-xxs">
              <Text className="font-sans-medium text-caption text-on-dark">
                {currentPage + 1} / {pageUrls.length}
              </Text>
            </View>
            <Pressable
              onPress={() => setMode((current) => (current === 'paged' ? 'scroll' : 'paged'))}
              hitSlop={16}
              className="h-10 w-10 items-center justify-center rounded-full bg-black/60">
              {mode === 'paged' ? (
                <GalleryVertical color="#f7f5f2" size={20} />
              ) : (
                <GalleryHorizontal color="#f7f5f2" size={20} />
              )}
            </Pressable>
          </View>
        </SafeAreaView>
      ) : null}

      {chromeVisible ? (
        <SafeAreaView
          edges={['bottom']}
          pointerEvents="none"
          className="absolute inset-x-0 bottom-0 items-center px-md">
          <View className="mb-xs rounded-full bg-black/60 px-md py-xxs">
            <Text className="text-center font-sans text-caption text-on-dark" numberOfLines={2}>
              {creditLabel(chapterMeta?.scanlationGroups ?? [])}
            </Text>
          </View>
        </SafeAreaView>
      ) : null}
    </View>
  );
}
