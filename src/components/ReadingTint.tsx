import { Platform, StyleSheet, View } from 'react-native';

/**
 * Rona hangat di atas halaman (DECISIONS.md #032). `multiply` membuat putih
 * jadi krem dan hitam tetap hitam; Android 9 ke bawah belum mendukungnya, jadi
 * di sana dipakai lapisan tembus pandang.
 */
export default function ReadingTint() {
  const canBlend = Platform.OS !== 'android' || Number(Platform.Version) >= 29;
  return (
    <View
      testID="reading-tint"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, canBlend ? styles.multiply : styles.overlay]}
    />
  );
}

const styles = StyleSheet.create({
  multiply: { backgroundColor: '#f4dcb4', mixBlendMode: 'multiply' },
  overlay: { backgroundColor: 'rgba(214, 137, 16, 0.16)' },
});
