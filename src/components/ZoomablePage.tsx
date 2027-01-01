import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { clampOffset, clampScale, DOUBLE_TAP_SCALE, offsetAfterZoom } from '../utils/zoom';

/** Di bawah ini hasil cubitan dianggap kembali ke ukuran awal. */
const SNAP_BACK_SCALE = 1.05;
/** Jari yang bergeser lebih jauh dari ini bukan ketukan, tapi geser halaman. */
const TAP_SLOP = 10;

interface ZoomablePageProps {
  width: number;
  height: number;
  testID: string;
  onPress: () => void;
  onZoomChange: (isZoomed: boolean) => void;
  children: ReactNode;
}

/**
 * Cubit untuk memperbesar sampai 4x, geser saat diperbesar, ketuk dua kali
 * untuk 2,5x (DECISIONS.md #032).
 */
export default function ZoomablePage({
  width,
  height,
  testID,
  onPress,
  onZoomChange,
  children,
}: ZoomablePageProps) {
  const [isZoomed, setIsZoomed] = useState(false);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  // Nilai saat gestur mulai.
  const startScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const changeZoom = (zoomed: boolean) => {
    setIsZoomed(zoomed);
    onZoomChange(zoomed);
  };

  const pinch = usePinchGesture({
    testID: `${testID}-pinch`,
    onActivate: () => {
      'worklet';
      startScale.value = scale.value;
      startX.value = x.value;
      startY.value = y.value;
      // Sejak cubitan mulai, halaman tidak boleh ikut tergeser.
      scheduleOnRN(changeZoom, true);
    },
    onUpdate: (event) => {
      'worklet';
      const next = clampScale(startScale.value * event.scale);
      const ratio = next / startScale.value;
      scale.value = next;
      x.value = clampOffset(offsetAfterZoom(event.focalX, width, startX.value, ratio), width, next);
      y.value = clampOffset(offsetAfterZoom(event.focalY, height, startY.value, ratio), height, next);
    },
    onDeactivate: () => {
      'worklet';
      const zoomed = scale.value > SNAP_BACK_SCALE;
      if (!zoomed) {
        scale.value = withTiming(1);
        x.value = withTiming(0);
        y.value = withTiming(0);
      }
      scheduleOnRN(changeZoom, zoomed);
    },
  });

  const pan = usePanGesture({
    testID: `${testID}-pan`,
    enabled: isZoomed,
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      startX.value = x.value;
      startY.value = y.value;
    },
    onUpdate: (event) => {
      'worklet';
      x.value = clampOffset(startX.value + event.translationX, width, scale.value);
      y.value = clampOffset(startY.value + event.translationY, height, scale.value);
    },
  });

  const doubleTap = useTapGesture({
    testID: `${testID}-double-tap`,
    numberOfTaps: 2,
    maxDistance: TAP_SLOP,
    runOnJS: true,
    onActivate: (event) => {
      const next = isZoomed ? 1 : DOUBLE_TAP_SCALE;
      const offsetX = offsetAfterZoom(event.x, width, 0, next);
      const offsetY = offsetAfterZoom(event.y, height, 0, next);
      scale.value = withTiming(next);
      x.value = withTiming(clampOffset(offsetX, width, next));
      y.value = withTiming(clampOffset(offsetY, height, next));
      changeZoom(!isZoomed);
    },
  });

  // Menunggu ketuk kedua dulu, jadi toolbar muncul sedikit lebih lambat.
  const tap = useTapGesture({
    testID: `${testID}-tap`,
    maxDistance: TAP_SLOP,
    runOnJS: true,
    onActivate: onPress,
  });

  const gesture = useCompetingGestures(
    useSimultaneousGestures(pinch, pan),
    useExclusiveGestures(doubleTap, tap),
  );

  const zoomStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.frame, { width, height }]} collapsable={false}>
        <Animated.View style={[{ width, height }, zoomStyle]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ frame: { overflow: 'hidden' } });
