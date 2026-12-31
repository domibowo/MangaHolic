import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import type { ReactElement } from 'react';

import Button from './Button';
import MangaCard from './MangaCard';
import ScrollTopButton from './ScrollTopButton';
import { useTheme } from '../hooks/theme';
import type { MangaListItem } from '../types/manga';

const GRID_COLUMNS = 2;

interface MangaRow {
  key: string;
  items: MangaListItem[];
}

type ListEntry =
  | { type: 'sticky' }
  | { type: 'loading' }
  | { type: 'error' }
  | { type: 'empty' }
  | { type: 'row'; row: MangaRow };

function chunkIntoRows(mangaList: MangaListItem[]): MangaRow[] {
  const rows: MangaRow[] = [];
  for (let i = 0; i < mangaList.length; i += GRID_COLUMNS) {
    rows.push({ key: mangaList[i].id, items: mangaList.slice(i, i + GRID_COLUMNS) });
  }
  return rows;
}

interface MangaGridProps {
  data: MangaListItem[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onPressManga: (mangaId: string) => void;
  emptyMessage: string;
  errorMessage?: string;
  /** Konten non-sticky di atas grid (mis. judul & rak di Browse) — scroll bersama grid. */
  ListHeaderComponent?: ReactElement;
  /**
   * Konten sticky yang nempel di bawah `ListHeaderComponent` begitu grid
   * discroll (mis. dropdown filter di Browse, search-input di Search) —
   * lihat DESIGN.md § Navigasi.
   */
  stickyContent?: ReactElement;
  contentContainerClassName?: string;
  /** Dipanggil saat scroll mendekati akhir, untuk memuat halaman berikutnya. */
  onEndReached?: () => void;
  isLoadingMore?: boolean;
  hasLoadMoreError?: boolean;
  onRetryLoadMore?: () => void;
  /** Saat berubah (ganti filter / kata kunci), grid kembali ke baris pertamanya. */
  resetKey?: string;
  /** Diisi = list bisa ditarik ke bawah untuk memuat ulang. */
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

// Dipakai bersama Browse (Milestone 5) & Search (Milestone 6) supaya card
// manga, chunking 2-kolom, dan state loading/error/empty tidak diduplikasi.
export default function MangaGrid({
  data,
  isLoading,
  isError,
  onRetry,
  onPressManga,
  emptyMessage,
  errorMessage = "Couldn't load manga. Check your internet connection and try again.",
  ListHeaderComponent,
  stickyContent,
  contentContainerClassName = 'pb-xl',
  onEndReached,
  isLoadingMore,
  hasLoadMoreError,
  onRetryLoadMore,
  resetKey,
  onRefresh,
  isRefreshing = false,
}: MangaGridProps) {
  const colors = useTheme();
  const listRef = useRef<FlatList<ListEntry>>(null);

  const [headerHeight, setHeaderHeight] = useState(0);
  const [listHeight, setListHeight] = useState(0);
  const headerHeightRef = useRef(0);
  headerHeightRef.current = headerHeight;
  const previousResetKey = useRef(resetKey);
  const [isScrolledFar, setIsScrolledFar] = useState(false);

  // Tanpa ini, user yang sudah scroll jauh mendarat di dasar hasil yang baru,
  // lalu halaman berikutnya langsung ikut dimuat. Tujuannya awal grid (di
  // bawah header), supaya hasilnya tidak tertutup konten header yang tinggi.
  useEffect(() => {
    if (previousResetKey.current === resetKey) {
      return;
    }
    previousResetKey.current = resetKey;
    listRef.current?.scrollToOffset({ offset: headerHeightRef.current, animated: false });
  }, [resetKey]);

  const listData: ListEntry[] = useMemo(() => {
    let body: ListEntry[];
    if (isLoading) {
      body = [{ type: 'loading' }];
    } else if (isError) {
      body = [{ type: 'error' }];
    } else {
      const rows = chunkIntoRows(data ?? []);
      body = rows.length === 0 ? [{ type: 'empty' }] : rows.map((row) => ({ type: 'row', row }));
    }
    return stickyContent ? [{ type: 'sticky' }, ...body] : body;
  }, [isLoading, isError, data, stickyContent]);

  // RN menghitung stickyHeaderIndices TERMASUK offset ListHeaderComponent
  // (+1 kalau ada) — dienkapsulasi di sini supaya konsumen komponen ini
  // tidak perlu tahu kuirk internal tersebut (lihat TODO.md Milestone 5).
  const stickyHeaderIndices = stickyContent ? [ListHeaderComponent ? 1 : 0] : undefined;

  function renderItem({ item }: { item: ListEntry }) {
    switch (item.type) {
      case 'sticky':
        return stickyContent ?? null;

      case 'loading':
        return (
          <View className="items-center py-xxl">
            <ActivityIndicator color={colors.ink} />
          </View>
        );

      case 'error':
        return (
          <View className="mx-md mt-md items-center rounded-lg bg-surface-soft px-lg py-xxl">
            <Text className="text-center font-sans text-body-md text-ink-muted">
              {errorMessage}
            </Text>
            <Button label="Try again" variant="secondary" onPress={onRetry} className="mt-md" />
          </View>
        );

      case 'empty':
        return (
          <View className="mx-md mt-md items-center rounded-lg bg-surface-soft px-lg py-xxl">
            <Text className="text-center font-sans text-body-md text-ink-muted">
              {emptyMessage}
            </Text>
          </View>
        );

      case 'row':
        return (
          <View className="flex-row gap-sm px-md pt-sm">
            {item.row.items.map((manga) => (
              <MangaCard key={manga.id} manga={manga} onPress={() => onPressManga(manga.id)} />
            ))}
            {item.row.items.length < GRID_COLUMNS ? <View className="flex-1" /> : null}
          </View>
        );
    }
  }

  let footer: ReactElement | undefined;
  if (isLoadingMore) {
    footer = (
      <View className="items-center py-md">
        <ActivityIndicator color={colors.ink} />
      </View>
    );
  } else if (hasLoadMoreError) {
    footer = (
      <View className="items-center px-md py-md">
        <Text className="font-sans text-body-sm text-ink-muted">Couldn't load more.</Text>
        <Button label="Try again" variant="secondary" onPress={onRetryLoadMore} className="mt-xs" />
      </View>
    );
  }

  return (
    <View className="flex-1">
      <FlatList
        ref={listRef}
        data={listData}
        onEndReached={onEndReached}
        onEndReachedThreshold={1}
        refreshControl={
          onRefresh && (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={colors.ink}
              colors={[colors.ink]}
              progressBackgroundColor={colors.surface}
            />
          )
        }
        // Tanpa ini, tap pertama saat keyboard terbuka cuma menutup keyboard.
        keyboardShouldPersistTaps="handled"
        ListFooterComponent={footer}
        keyExtractor={(item, index) => (item.type === 'row' ? item.row.key : `${item.type}-${index}`)}
        renderItem={renderItem}
        ListHeaderComponent={
          ListHeaderComponent && (
            <View
              testID="grid-header"
              onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
              {ListHeaderComponent}
            </View>
          )
        }
        onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
        // Tombol ke atas baru muncul setelah lewat satu layar penuh.
        onScroll={(event) =>
          setIsScrolledFar(listHeight > 0 && event.nativeEvent.contentOffset.y > listHeight)
        }
        scrollEventThrottle={100}
        // Selagi hasil baru dimuat isinya pendek; tanpa tinggi minimum list
        // tidak bisa bertahan di awal grid dan melorot ke header.
        contentContainerStyle={
          headerHeight > 0 ? { minHeight: headerHeight + listHeight } : undefined
        }
        stickyHeaderIndices={stickyHeaderIndices}
        contentContainerClassName={contentContainerClassName}
      />
      {isScrolledFar ? (
        <ScrollTopButton
          onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
        />
      ) : null}
    </View>
  );
}
