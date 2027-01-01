import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type ThemePreference = 'system' | 'light' | 'dark';

interface SettingsState {
  /** `system` = ikut tema HP. */
  theme: ThemePreference;
  /** Mode baca hangat di Reader. Opsional: data tersimpan lama belum punya ini. */
  readingTint?: boolean;
  /** Kekuatan rona hangat, 0.1–1. Kosong = `DEFAULT_TINT_STRENGTH`. */
  readingTintStrength?: number;
}

export const DEFAULT_TINT_STRENGTH = 0.5;

const initialState: SettingsState = {
  theme: 'system',
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    setTheme(state, action: PayloadAction<ThemePreference>) {
      state.theme = action.payload;
    },
    toggleReadingTint(state) {
      state.readingTint = !state.readingTint;
    },
    setReadingTintStrength(state, action: PayloadAction<number>) {
      state.readingTintStrength = action.payload;
    },
  },
});

export const { setTheme, toggleReadingTint, setReadingTintStrength } = settingsSlice.actions;
export default settingsSlice.reducer;
