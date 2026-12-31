import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type ThemePreference = 'system' | 'light' | 'dark';

interface SettingsState {
  /** `system` = ikut tema HP. */
  theme: ThemePreference;
  /** Mode baca hangat di Reader. Opsional: data tersimpan lama belum punya ini. */
  readingTint?: boolean;
}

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
  },
});

export const { setTheme, toggleReadingTint } = settingsSlice.actions;
export default settingsSlice.reducer;
