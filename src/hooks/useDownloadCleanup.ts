import { useEffect } from 'react';
import { useStore } from 'react-redux';

import { deleteUnknownChapterPages } from '../api/chapterStorage';
import type { RootState } from '../store';

/**
 * App yang ditutup di tengah unduhan meninggalkan halaman tanpa catatan: tidak
 * tampil di Downloads, jadi tidak bisa dihapus. Dibuang saat app dibuka.
 */
export function useDownloadCleanup() {
  const store = useStore<RootState>();

  useEffect(() => {
    deleteUnknownChapterPages((chapterId) => {
      const { downloads, activeDownloads } = store.getState();
      return Boolean(downloads.chapters[chapterId] || activeDownloads[chapterId]);
    });
  }, [store]);
}
