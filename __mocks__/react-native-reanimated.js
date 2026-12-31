// Mock kecil, hanya untuk API yang dipakai app. Mock bawaan Reanimated gagal
// dimuat di Jest dengan preset React Native ini. Gerak tidak diuji di sini.
const React = require('react');
const { View } = require('react-native');

module.exports = {
  __esModule: true,
  // createAnimatedComponent dipanggil react-native-gesture-handler saat dimuat.
  default: { View, createAnimatedComponent: (component) => component },
  Easing: { linear: (x) => x },
  useAnimatedStyle: (style) => style(),
  useReducedMotion: () => false,
  useSharedValue: (initial) => React.useRef({ value: initial }).current,
  withTiming: (value) => value,
};
