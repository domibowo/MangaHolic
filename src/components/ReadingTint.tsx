import { Platform, StyleSheet, View } from 'react-native';

/**
 * Rona hangat di atas halaman (DECISIONS.md #032). `multiply` membuat putih
 * jadi krem dan hitam tetap hitam; Android 9 ke bawah belum mendukungnya, jadi
 * di sana dipakai lapisan tembus pandang. `strength` 0.5 = rona bawaan.
 */
export default function ReadingTint({ strength }: { strength: number }) {
  const canBlend = Platform.OS !== 'android' || Number(Platform.Version) >= 29;
  // Di mode `multiply` putih berarti tanpa efek, jadi kekuatan diatur dengan
  // menjauhkan warnanya dari putih.
  const [red, green, blue] = [244, 220, 180].map((channel) =>
    Math.round(255 - (255 - channel) * strength * 2),
  );
  return (
    <View
      testID="reading-tint"
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        canBlend
          ? [styles.multiply, { backgroundColor: `rgb(${red}, ${green}, ${blue})` }]
          : { backgroundColor: `rgba(214, 137, 16, ${Number((0.32 * strength).toFixed(3))})` },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  multiply: { mixBlendMode: 'multiply' },
});
