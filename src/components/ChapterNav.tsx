import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

function ArrowButton({
  label,
  icon: Icon,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={8}
      className={`h-10 w-10 items-center justify-center rounded-full bg-black/60 ${onPress ? '' : 'opacity-40'}`}>
      <Icon color="#f7f5f2" size={20} />
    </Pressable>
  );
}

interface ChapterNavProps {
  /** Nama chapter yang sedang dibuka, kalau sudah diketahui. */
  label?: string;
  /** Kosong = tidak ada chapter ke arah itu; tombolnya nonaktif. */
  onPrevious?: () => void;
  onNext?: () => void;
}

export default function ChapterNav({ label, onPrevious, onNext }: ChapterNavProps) {
  return (
    <View pointerEvents="box-none" className="flex-row items-center gap-sm">
      <ArrowButton label="Previous chapter" icon={ChevronLeft} onPress={onPrevious} />
      {label ? (
        <View className="rounded-full bg-black/60 px-md py-xxs">
          <Text className="font-sans-medium text-caption text-on-dark">{label}</Text>
        </View>
      ) : null}
      <ArrowButton label="Next chapter" icon={ChevronRight} onPress={onNext} />
    </View>
  );
}
