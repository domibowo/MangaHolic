import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import type { ReactNode } from 'react';

import { useTheme } from '../hooks/theme';
import Button from './Button';

interface ShelfProps {
  title: string;
  /** Keterangan kecil di bawah judul. */
  subtitle?: string;
  /**
   * Tinggi minimum isi rak, supaya grid di bawahnya tidak melompat saat data
   * datang. Bukan tinggi tetap: huruf yang diperbesar perlu ruang lebih.
   */
  height: number;
  isLoading: boolean;
  isError: boolean;
  isEmpty: boolean;
  onRetry: () => void;
  testID: string;
  children: ReactNode;
}

/** Satu bagian Browse yang digeser ke samping, dengan state-nya sendiri. */
export default function Shelf({
  title,
  subtitle,
  height,
  isLoading,
  isError,
  isEmpty,
  onRetry,
  testID,
  children,
}: ShelfProps) {
  const colors = useTheme();
  let body: ReactNode;
  if (isLoading) {
    body = <ActivityIndicator color={colors.ink} />;
  } else if (isError) {
    body = (
      <>
        <Text className="font-sans text-body-sm text-ink-muted">Couldn't load this list.</Text>
        <Button label="Try again" variant="secondary" onPress={onRetry} className="mt-xs" />
      </>
    );
  } else if (isEmpty) {
    body = <Text className="font-sans text-body-sm text-ink-muted">Nothing here yet.</Text>;
  }

  return (
    <View className="pb-md" testID={testID}>
      <View className="px-md pb-xs">
        <Text className="font-heading text-heading-2 text-ink">{title}</Text>
        {subtitle ? (
          <Text className="font-sans text-caption text-ink-muted">{subtitle}</Text>
        ) : null}
      </View>
      {body ? (
        <View className="items-center justify-center" style={{ minHeight: height }}>
          {body}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ minHeight: height }}
          contentContainerClassName="gap-sm px-md">
          {children}
        </ScrollView>
      )}
    </View>
  );
}
