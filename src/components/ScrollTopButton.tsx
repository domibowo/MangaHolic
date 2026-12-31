import { ArrowUp } from 'lucide-react-native';
import { Pressable } from 'react-native';

interface ScrollTopButtonProps {
  onPress: () => void;
}

// Bayangan "soft" dari DESIGN.md § Elevation; netral, bukan kuning, karena
// kuning disimpan untuk aksi utama.
const SHADOW = {
  shadowColor: '#211f1c',
  shadowOpacity: 0.12,
  shadowOffset: { width: 0, height: 2 },
  shadowRadius: 6,
  elevation: 3,
};

export default function ScrollTopButton({ onPress }: ScrollTopButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Scroll to top"
      onPress={onPress}
      style={SHADOW}
      className="absolute bottom-md right-md h-11 w-11 items-center justify-center rounded-full border border-hairline bg-surface">
      <ArrowUp color="#211f1c" size={20} />
    </Pressable>
  );
}
