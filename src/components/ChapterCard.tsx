import { Image, Pressable, Text, View } from 'react-native';

interface ChapterCardProps {
  title: string;
  coverUrl: string | null;
  subtitle: string;
  onPress: () => void;
}

/** Kartu mendatar kecil di rak "New chapters": cover di kiri, judul & chapter di kanan. */
export default function ChapterCard({ title, coverUrl, subtitle, onPress }: ChapterCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      className="min-h-[72px] w-[176px] flex-row items-center gap-xs active:opacity-70">
      <View className="h-[72px] w-[48px] overflow-hidden rounded-sm bg-surface-soft">
        {coverUrl ? (
          <Image source={{ uri: coverUrl }} className="h-full w-full" resizeMode="cover" />
        ) : null}
      </View>
      <View className="flex-1">
        <Text className="font-sans-medium text-body-sm text-ink" numberOfLines={2}>
          {title}
        </Text>
        <Text className="mt-[2px] font-sans text-caption text-ink-muted" numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
