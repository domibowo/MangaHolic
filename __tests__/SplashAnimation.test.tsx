/**
 * @format
 */
import { StyleSheet, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import * as Reanimated from 'react-native-reanimated';

// @ts-expect-error Parser internal React Native, tidak punya type declaration.
import processTransformOrigin from 'react-native/Libraries/StyleSheet/processTransformOrigin'; // eslint-disable-line @react-native/no-deep-imports

import SplashAnimation from '../src/components/SplashAnimation';

async function renderSplash(onDone = jest.fn()) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = ReactTestRenderer.create(<SplashAnimation onDone={onDone} />);
  });
  return renderer;
}

function overlay(renderer: ReactTestRenderer.ReactTestRenderer) {
  return renderer.root
    .findAllByType(View)
    .find((view) => view.props.testID === 'splash-animation');
}

function layOut(renderer: ReactTestRenderer.ReactTestRenderer) {
  return act(async () => overlay(renderer)!.props.onLayout());
}

function wait(ms: number) {
  return act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('skips the animation when the phone asks for less motion', async () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);

  const onDone = jest.fn();
  const renderer = await renderSplash(onDone);

  expect(renderer.toJSON()).toBeNull();
  expect(onDone).toHaveBeenCalled();
});

// Dibaca dengan parser React Native: teks berdesimal ("80.5px") salah dibaca.
test('zooms toward the middle of the cream panel', async () => {
  const renderer = await renderSplash();

  const origins = renderer.root
    .findAllByType(View)
    .map((view) => StyleSheet.flatten(view.props.style)?.transformOrigin)
    .filter((origin) => origin !== undefined)
    .map((origin) =>
      typeof origin === 'string' ? processTransformOrigin(origin) : origin,
    );

  expect(origins).toEqual([[80.5, 84.5, 0]]);
});

// Tanpa ini Android memudarkan tiap lapisan sendiri dan kotak kuning tembus.
test('fades out as one picture', async () => {
  const renderer = await renderSplash();

  const composited = renderer.root
    .findAllByType(View)
    .filter((view) => view.props.needsOffscreenAlphaCompositing);

  expect(composited).toHaveLength(1);
});

// Satu test berurutan: "sudah diputar" diingat selama proses app hidup.
test('covers the screen, then removes itself and does not play again', async () => {
  const onDone = jest.fn();
  const renderer = await renderSplash(onDone);

  await layOut(renderer);
  await wait(1000);
  // Layout ulang (mis. rotasi) tidak boleh mengulang atau memperpanjang animasi.
  await layOut(renderer);
  await wait(1000);
  expect(overlay(renderer)).toBeDefined();
  expect(onDone).not.toHaveBeenCalled();

  await wait(50);
  expect(onDone).toHaveBeenCalled();
  expect(renderer.toJSON()).toBeNull();

  const again = await renderSplash();
  expect(again.toJSON()).toBeNull();
});
