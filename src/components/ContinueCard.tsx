import { Image, Pressable, Text, View } from 'react-native';

interface ContinueCardProps {
  title: string;
  coverUrl: string | null;
  /** Baris di bawah judul: label chapter, lalu halaman. */
  details: string[];
  onPress: () => void;
}

/** Kartu di rak "Continue reading": cover di kiri, posisi baca di kanan. */
export default function ContinueCard({ title, coverUrl, details, onPress }: ContinueCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, ...details].join(', ')}
      className="min-h-[96px] w-[184px] flex-row items-center gap-xs active:opacity-70">
      <View className="h-[96px] w-[64px] overflow-hidden rounded-sm bg-surface-soft">
        {coverUrl ? (
          <Image source={{ uri: coverUrl }} className="h-full w-full" resizeMode="cover" />
        ) : null}
      </View>
      <View className="flex-1">
        <Text className="font-sans-medium text-body-sm text-ink" numberOfLines={2}>
          {title}
        </Text>
        {details.map((detail) => (
          <Text
            key={detail}
            className="mt-[2px] font-sans text-caption text-ink-muted"
            numberOfLines={2}>
            {detail}
          </Text>
        ))}
      </View>
    </Pressable>
  );
}
