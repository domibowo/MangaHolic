/**
 * @format
 */

import React from 'react';
import { StatusBar } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

// Tanpa mock ini SafeAreaProvider tidak pernah merender isinya di Jest.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/navigation/RootNavigator', () => () => null);

// HP dalam mode gelap; app ini hanya punya tampilan terang.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});

test('keeps dark status bar icons when the phone is in dark mode', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    // Menunggu redux-persist selesai memuat.
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  });

  expect(renderer.root.findByType(StatusBar).props.barStyle).toBe('dark-content');
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('puts the splash animation over the app', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });

  expect(renderer.root.findAllByProps({ testID: 'splash-animation' })).not.toHaveLength(0);
  await ReactTestRenderer.act(async () => renderer.unmount());
});
