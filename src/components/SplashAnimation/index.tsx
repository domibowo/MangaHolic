import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

/**
 * Lanjutan splash native (kotak kuning kosong di tengah layar): tiga panel
 * masuk, kotak meletup bersama garis kecepatan, lalu zoom ke panel krem yang
 * warnanya sama dengan latar app. Waktu dalam ms, lihat DECISIONS.md #029.
 */
const DURATION = 2050;
// Harus sama dengan kotak di splash native (Android dan iOS).
const TILE = 128;
// Pusat panel krem di dalam kotak, dan setengah ukurannya: tujuan zoom.
const FOCUS_X = 80.5;
const FOCUS_Y = 84.5;
const FOCUS_HALF_WIDTH = 18;
const FOCUS_HALF_HEIGHT = 17;

// Koordinat sama dengan splash_icon.xml: kotak ada di 80..208 pada bidang 288.
const PANEL_TOP = 'M106.5 106.5H141.5L132.75 181.5H106.5Z';
const PANEL_RIGHT = 'M147.5 106.5H181.5V141.5H143.38Z';
const PANEL_BOTTOM = 'M142.62 147.5H181.5V181.5H138.75Z';

// Sepuluh garis runcing yang memancar dari tengah layar, dalam satuan layar.
// Pangkalnya di 150 supaya tidak menabrak tulisan di bawah kotak.
function speedLines(length: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = ((i * 36 + (i % 2) * 11) * Math.PI) / 180;
    const point = (radius: number, offset: number) =>
      `${radius * Math.cos(angle + offset)} ${radius * Math.sin(angle + offset)}`;
    return `M${point(150, 0)}L${point(length, -0.025)}L${point(length, 0.025)}Z`;
  }).join('');
}

// Hanya diputar sekali selama proses app hidup.
let hasPlayed = false;

function progress(time: number, from: number, to: number) {
  'worklet';
  return Math.min(1, Math.max(0, (time - from) / (to - from)));
}

// Sedikit melewati tujuan lalu kembali, seperti panel yang menghantam.
function slam(x: number) {
  'worklet';
  return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
}

function Panel({ path, color }: { path: string; color: string }) {
  return (
    <Svg width={TILE} height={TILE} viewBox="80 80 128 128">
      <Path d={path} fill={color} />
    </Svg>
  );
}

export default function SplashAnimation({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [isDone, setDone] = useState(hasPlayed);
  const time = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  // Dimulai setelah lapisan ini benar-benar terpasang, dan hanya sekali.
  const start = useCallback(() => {
    if (timer.current) {
      return;
    }
    time.value = withTiming(DURATION, { duration: DURATION, easing: Easing.linear });
    // Dilepas lewat timer JavaScript supaya tidak bergantung pada callback animasi.
    timer.current = setTimeout(() => {
      hasPlayed = true;
      setDone(true);
    }, DURATION);
  }, [time]);

  // Cukup besar untuk membuat panel krem menutupi seluruh layar.
  const maxZoom =
    Math.max(
      (width / 2 + FOCUS_X - TILE / 2) / FOCUS_HALF_WIDTH,
      (height / 2 + FOCUS_Y - TILE / 2) / FOCUS_HALF_HEIGHT,
    ) + 1;

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress(time.value, 1800, DURATION),
  }));
  const linesStyle = useAnimatedStyle(() => ({
    opacity: progress(time.value, 580, 760) * (1 - progress(time.value, 1130, 1400)),
    // Tidak boleh di bawah 1: tepi gambarnya akan terlihat memotong garis.
    transform: [{ scale: 1 + 0.3 * progress(time.value, 580, 1400) }],
  }));
  const zoomStyle = useAnimatedStyle(() => ({
    transform: [{ scale: Math.pow(maxZoom, progress(time.value, 1400, 1800) ** 2) }],
  }));
  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.18 * Math.sin(Math.PI * progress(time.value, 580, 970)) }],
  }));
  const topStyle = useAnimatedStyle(() => ({
    opacity: time.value > 70 ? 1 : 0,
    transform: [{ translateY: (slam(progress(time.value, 70, 320)) - 1) * (height / 2 + TILE) }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    opacity: time.value > 220 ? 1 : 0,
    transform: [{ translateX: (1 - slam(progress(time.value, 220, 470))) * (width / 2 + TILE) }],
  }));
  const bottomStyle = useAnimatedStyle(() => ({
    opacity: time.value > 360 ? 1 : 0,
    transform: [{ translateY: (1 - slam(progress(time.value, 360, 610))) * (height / 2 + TILE) }],
  }));
  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: progress(time.value, 680, 1000) * (1 - progress(time.value, 1330, 1500)),
    transform: [{ translateY: 12 * (1 - progress(time.value, 680, 1000)) }],
  }));

  const isHidden = isDone || reducedMotion;
  useEffect(() => {
    if (isHidden) {
      onDone();
    }
  }, [isHidden, onDone]);

  if (isHidden) {
    return null;
  }

  return (
    <View testID="splash-animation" onLayout={start} style={StyleSheet.absoluteFill}>
      {/* Dipudarkan sebagai satu gambar, bukan lapisan demi lapisan. */}
      <Animated.View needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, overlayStyle]}>
        <View className="flex-1 items-center justify-center bg-[#f7f5f2]">
          <Animated.View style={[StyleSheet.absoluteFill, linesStyle]}>
            <Svg width={width} height={height} viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}>
              <Path d={speedLines(Math.hypot(width, height) / 2 + 40)} fill="#211f1c" />
            </Svg>
          </Animated.View>

          <Animated.View style={[styles.zoom, zoomStyle]}>
            <Animated.View style={[styles.tileBox, popStyle]}>
              <View className="bg-brand-yellow" style={styles.tile} />
              <Animated.View style={[StyleSheet.absoluteFill, topStyle]}>
                <Panel path={PANEL_TOP} color="#211f1c" />
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, rightStyle]}>
                <Panel path={PANEL_RIGHT} color="#211f1c" />
              </Animated.View>
              <Animated.View style={[StyleSheet.absoluteFill, bottomStyle]}>
                <Panel path={PANEL_BOTTOM} color="#f7f5f2" />
              </Animated.View>
            </Animated.View>
          </Animated.View>

          <Animated.View style={[styles.wordmark, { top: height / 2 + 78 }, wordmarkStyle]}>
            <Text className="text-center font-heading text-ink-on-yellow" style={styles.wordmarkText}>
              Mangaholic
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  zoom: {
    width: TILE,
    height: TILE,
    // Harus array: React Native salah membaca teks berdesimal seperti "80.5px".
    transformOrigin: [FOCUS_X, FOCUS_Y, 0],
  },
  tileBox: {
    width: TILE,
    height: TILE,
  },
  tile: {
    ...StyleSheet.absoluteFill,
    borderRadius: 28.8,
  },
  wordmark: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  wordmarkText: {
    fontSize: 32,
  },
});
