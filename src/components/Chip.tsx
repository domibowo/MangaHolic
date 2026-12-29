import { Text, View } from 'react-native';

export type ChipTone = 'teal' | 'coral' | 'rose' | 'sky';

interface ChipProps {
  label: string;
  tone?: ChipTone;
}

// Lihat DESIGN.md `components.chip-genre` — palet pastel ala Miro sticky-note.
const TONE_STYLE: Record<ChipTone, { container: string; text: string }> = {
  teal: { container: 'bg-teal-soft', text: 'text-accent-teal' },
  coral: { container: 'bg-coral-soft', text: 'text-accent-coral' },
  rose: { container: 'bg-rose-soft', text: 'text-accent-rose' },
  sky: { container: 'bg-sky-soft', text: 'text-accent-sky' },
};

export default function Chip({ label, tone = 'teal' }: ChipProps) {
  return (
    <View className={`rounded-full px-[10px] py-[4px] ${TONE_STYLE[tone].container}`}>
      <Text className={`font-sans-medium text-caption ${TONE_STYLE[tone].text}`}>{label}</Text>
    </View>
  );
}
