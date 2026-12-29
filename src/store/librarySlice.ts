import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface ReadingPosition {
  chapterId: string;
  /** Index halaman, mulai dari 0. */
  page: number;
}

interface LibraryState {
  bookmarkedMangaIds: string[];
  /** Per manga. Opsional: data yang tersimpan versi lama belum punya ini. */
  lastRead?: Record<string, ReadingPosition>;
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

export const { addBookmark, removeBookmark, saveReadingPosition } = librarySlice.actions;
export default librarySlice.reducer;
