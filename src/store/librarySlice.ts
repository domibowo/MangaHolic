import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { HISTORY_LIMITS, toLocalDay, type ReadingHistory } from '../utils/readingStatus';

export interface ReadingPosition {
  chapterId: string;
  /** Index halaman, mulai dari 0. */
  page: number;
}

/** Satu kejadian baca, dikirim Reader saat halaman tampil. */
export interface ReadingRecord {
  mangaId: string;
  chapterId: string;
  at: number;
  chapterLabel?: string;
  chapterCount?: number;
  /** Halaman terakhir chapter sudah tercapai. */
  finished: boolean;
  /** Chapter dibaca di situs resmi lewat WebView. */
  external: boolean;
}

const addUnique = (list: string[], value: string, limit: number) =>
  list.includes(value) || list.length >= limit ? list : [...list, value];

interface LibraryState {
  bookmarkedMangaIds: string[];
  /** Per manga. Opsional: data yang tersimpan versi lama belum punya ini. */
  lastRead?: Record<string, ReadingPosition>;
  /** Per manga, untuk Continue reading dan For you. Opsional seperti `lastRead`. */
  history?: Record<string, ReadingHistory>;
}

const initialState: LibraryState = {
  bookmarkedMangaIds: [],
};

const librarySlice = createSlice({
  name: 'library',
  initialState,
  reducers: {
    saveReadingPosition(state, action: PayloadAction<ReadingPosition & { mangaId: string }>) {
      const { mangaId, chapterId, page } = action.payload;
      state.lastRead ??= {};
      state.lastRead[mangaId] = { chapterId, page };
    },
    recordReading(state, action: PayloadAction<ReadingRecord>) {
      const { mangaId, chapterId, at, chapterLabel, chapterCount, finished, external } =
        action.payload;
      state.history ??= {};
      const previous = state.history[mangaId];
      // Label chapter sebelumnya tidak boleh menempel ke chapter lain.
      const keptLabel = previous?.chapterId === chapterId ? previous.chapterLabel : null;
      const finishedIds = previous?.finishedChapterIds ?? [];
      state.history[mangaId] = {
        lastReadAt: at,
        days: addUnique(previous?.days ?? [], toLocalDay(at), HISTORY_LIMITS.days),
        openedChapterIds: addUnique(
          previous?.openedChapterIds ?? [],
          chapterId,
          HISTORY_LIMITS.openedChapters,
        ),
        finishedChapterIds: finished
          ? addUnique(finishedIds, chapterId, HISTORY_LIMITS.finishedChapters)
          : finishedIds,
        chapterId,
        chapterLabel: chapterLabel ?? keptLabel,
        chapterCount: chapterCount ?? previous?.chapterCount ?? null,
        lastWasExternal: external,
        readExternally: external || (previous?.readExternally ?? false),
      };
    },
    addBookmark(state, action: PayloadAction<string>) {
      if (!state.bookmarkedMangaIds.includes(action.payload)) {
        state.bookmarkedMangaIds.push(action.payload);
      }
    },
    removeBookmark(state, action: PayloadAction<string>) {
      state.bookmarkedMangaIds = state.bookmarkedMangaIds.filter(
        (id) => id !== action.payload,
      );
    },
  },
});

export const { addBookmark, recordReading, removeBookmark, saveReadingPosition } =
  librarySlice.actions;
export default librarySlice.reducer;
