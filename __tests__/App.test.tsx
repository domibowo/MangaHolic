/**
 * @format
 */

import React from 'react';
import { Appearance, StatusBar } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { store } from '../src/store';
import { setTheme } from '../src/store/settingsSlice';

// Tanpa mock ini SafeAreaProvider tidak pernah merender isinya di Jest.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../src/navigation/RootNavigator', () => () => null);

// HP dalam mode gelap.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});

async function renderApp() {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    // Menunggu redux-persist selesai memuat.
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
  });
  return renderer;
}

test('puts the splash animation over the app', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });

  expect(renderer.root.findAllByProps({ testID: 'splash-animation' })).not.toHaveLength(0);
  await ReactTestRenderer.act(async () => renderer.unmount());
});

test('keeps status bar icons dark while the light splash is up', async () => {
  const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  store.dispatch(setTheme('dark'));
  const renderer = await renderApp();
  const barStyle = () => renderer.root.findByType(StatusBar).props.barStyle;

  expect(barStyle()).toBe('dark-content');

  jest.useFakeTimers();
  const splash = renderer.root.findAll(
    (node) => node.props.testID === 'splash-animation' && Boolean(node.props.onLayout),
  )[0];
  ReactTestRenderer.act(() => splash.props.onLayout());
  ReactTestRenderer.act(() => {
    jest.advanceTimersByTime(2100);
  });
  jest.useRealTimers();

  expect(barStyle()).toBe('light-content');
  await ReactTestRenderer.act(async () => renderer.unmount());
  setColorScheme.mockRestore();
});

test.each([
  ['system', 'light-content', 'unspecified'],
  ['light', 'dark-content', 'light'],
  ['dark', 'light-content', 'dark'],
] as const)('theme "%s" on a dark phone', async (preference, barStyle, nativeScheme) => {
  const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  store.dispatch(setTheme(preference));

  const renderer = await renderApp();

  expect(renderer.root.findByType(StatusBar).props.barStyle).toBe(barStyle);
  expect(setColorScheme).toHaveBeenLastCalledWith(nativeScheme);
  await ReactTestRenderer.act(async () => renderer.unmount());
  setColorScheme.mockRestore();
});

