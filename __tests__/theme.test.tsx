import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';

import ScrollTopButton from '../src/components/ScrollTopButton';
import ThemeProvider from '../src/components/ThemeProvider';
import { useTheme } from '../src/hooks/theme';
import { darkPalette, lightPalette } from '../src/utils/palette';
import tailwindConfig from '../tailwind.config';

const colors = (tailwindConfig as any).theme.extend.colors as Record<string, string>;

function Probe() {
  return <Text>{useTheme().canvas}</Text>;
}

function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
}

test('every themed Tailwind color has a light and a dark value', () => {
  const themed = Object.keys(colors).filter((name) => colors[name] === `var(--color-${name})`);
  expect(themed).toContain('canvas');
  expect(themed).toContain('ink');
  expect(Object.keys(lightPalette).sort()).toEqual([...themed].sort());
  expect(Object.keys(darkPalette).sort()).toEqual([...themed].sort());
});

test('the brand yellow and the text on it do not change with the theme', () => {
  expect(colors['brand-yellow']).toBe('#ffd02f');
  expect(colors['ink-on-yellow']).toBe('#211f1c');
});

test.each([
  ['light', lightPalette],
  ['dark', darkPalette],
] as const)('screens read the %s palette from the provider', (scheme, palette) => {
  const renderer = render(
    <ThemeProvider scheme={scheme}>
      <Probe />
    </ThemeProvider>,
  );
  expect(renderer.root.findByType(Text).props.children).toBe(palette.canvas);
});

test('icons take their color from the theme', () => {
  const renderer = render(
    <ThemeProvider scheme="dark">
      <ScrollTopButton onPress={() => {}} />
    </ThemeProvider>,
  );
  const colored = renderer.root.findAll((node) => node.props.color === darkPalette.ink);
  expect(colored.length).toBeGreaterThan(0);
});
