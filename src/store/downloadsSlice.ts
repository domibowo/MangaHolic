import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { DownloadedChapter } from '../types/manga';

/** Chapter yang sudah tersimpan. Di-persist. */
const downloadsSlice = createSlice({
  name: 'downloads',
  initialState: { chapters: {} as Record<string, DownloadedChapter> },
  reducers: {
    downloadSaved(state, action: PayloadAction<DownloadedChapter>) {
      state.chapters[action.payload.chapterId] = action.payload;
    },
    downloadRemoved(state, action: PayloadAction<string>) {
      delete state.chapters[action.payload];
    },
  },
});

export type ActiveDownload =
  | { status: 'downloading'; done: number; total: number }
  /** `external`: chapter hanya ada di situs resmi. */
  | { status: 'failed' | 'external' };

/**
 * Unduhan yang sedang berjalan atau gagal. Tidak di-persist: setelah app
 * ditutup tidak ada unduhan yang masih berjalan.
 */
const activeDownloadsSlice = createSlice({
  name: 'activeDownloads',
  initialState: {} as Record<string, ActiveDownload>,
  reducers: {
    downloadChanged(state, action: PayloadAction<{ chapterId: string; download: ActiveDownload }>) {
      state[action.payload.chapterId] = action.payload.download;
    },
    downloadSettled(state, action: PayloadAction<string>) {
      delete state[action.payload];
    },
  },
});

export const { downloadSaved, downloadRemoved } = downloadsSlice.actions;
export const { downloadChanged, downloadSettled } = activeDownloadsSlice.actions;
export const downloadsReducer = downloadsSlice.reducer;
export const activeDownloadsReducer = activeDownloadsSlice.reducer;
