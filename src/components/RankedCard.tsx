import { Image, Pressable, Text, View } from 'react-native';

interface RankedCardProps {
  /** Tanpa nomor, kartunya cover biasa (rak "For you"). */
  rank?: number;
  title: string;
  coverUrl: string | null;
  onPress: () => void;
}

/** Cover berjudul di rak Browse; bernomor urut di "Most popular". */
export default function RankedCard({ rank, title, coverUrl, onPress }: RankedCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rank ? `Number ${rank}, ${title}` : title}
      className="w-[104px] active:opacity-70">
      <View className="h-[156px] w-full overflow-hidden rounded-md bg-surface-soft">
        {coverUrl ? (
          <Image source={{ uri: coverUrl }} className="h-full w-full" resizeMode="cover" />
        ) : null}
        {rank ? (
          <View className="absolute bottom-0 left-0 min-w-[28px] items-center rounded-tr-md bg-canvas px-xs">
            <Text className="font-heading text-heading-2 text-ink">{rank}</Text>
          </View>
        ) : null}
      </View>
      <Text className="mt-xxs font-sans-medium text-body-sm text-ink" numberOfLines={2}>
        {title}
      </Text>
    </Pressable>
  );
}
