import { createContext, useContext } from 'react';

import { lightPalette, type Palette } from '../utils/palette';

export const ThemeContext = createContext<Palette>(lightPalette);

/** Warna tema untuk prop yang tidak bisa memakai className (ikon, navigator). */
export const useTheme = () => useContext(ThemeContext);
