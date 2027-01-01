import Slider from '@react-native-community/slider';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface TintSliderProps {
  /** Kekuatan rona saat slider dibuka. */
  value: number;
  onChange: (value: number) => void;
}

export default function TintSlider({ value, onChange }: TintSliderProps) {
  // Nilai awal saja: `value` yang ikut berubah selama digeser membuat thumb
  // tersendat.
  const [initialValue] = useState(value);

  return (
    <View className="mb-xs w-full max-w-[320px] flex-row items-center gap-sm rounded-full bg-black/60 px-md">
      <Text className="font-sans-medium text-caption text-on-dark">Warmth</Text>
      <Slider
        accessibilityLabel="Warmth"
        value={initialValue}
        onValueChange={onChange}
        minimumValue={0.1}
        maximumValue={1}
        step={0.05}
        minimumTrackTintColor="#ffd02f"
        maximumTrackTintColor="#6e685f"
        thumbTintColor="#ffd02f"
        style={styles.slider}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  slider: { flex: 1, height: 44 },
});
