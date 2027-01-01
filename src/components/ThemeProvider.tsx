import { vars } from 'nativewind';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemeContext } from '../hooks/theme';
import { darkPalette, lightPalette, type Palette } from '../utils/palette';

const toVars = (palette: Palette) =>
  vars(Object.fromEntries(Object.entries(palette).map(([name, value]) => [`--color-${name}`, value])));

const THEMES = {
  light: { palette: lightPalette, vars: toVars(lightPalette) },
  dark: { palette: darkPalette, vars: toVars(darkPalette) },
};

interface ThemeProviderProps {
  scheme: 'light' | 'dark';
  children: ReactNode;
}

/** Mengisi variabel warna untuk className dan `useTheme` untuk semua isinya. */
export default function ThemeProvider({ scheme, children }: ThemeProviderProps) {
  const theme = THEMES[scheme];
  return (
    <ThemeContext.Provider value={theme.palette}>
      <View style={[styles.fill, theme.vars]}>{children}</View>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
