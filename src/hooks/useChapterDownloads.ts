import { useCallback } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';

import { deleteChapterPages, saveChapterPages } from '../api/chapterStorage';
import { mangadexApi } from '../api/mangadexApi';
import type { AppDispatch, RootState } from '../store';
import {
  downloadChanged,
  downloadRemoved,
  downloadSaved,
  downloadSettled,
} from '../store/downloadsSlice';
import type { DownloadedChapter } from '../types/manga';

export type DownloadTarget = Pick<
  DownloadedChapter,
  'mangaId' | 'mangaTitle' | 'chapterId' | 'chapterLabel' | 'chapterNumber'
>;

export function useChapterDownloads() {
  const dispatch = useDispatch<AppDispatch>();
  const store = useStore<RootState>();
  const downloaded = useSelector((state: RootState) => state.downloads.chapters);
  const active = useSelector((state: RootState) => state.activeDownloads);

  const download = useCallback(
    async (target: DownloadTarget) => {
      const { chapterId } = target;
      // Dibaca dari store: dua tap cepat tidak boleh memulai dua unduhan.
      if (store.getState().activeDownloads[chapterId]?.status === 'downloading') {
        return;
      }
      const report = (done: number, total: number) =>
        dispatch(
          downloadChanged({ chapterId, download: { status: 'downloading', done, total } }),
        );
      report(0, 0);

      const chapterRequest = dispatch(mangadexApi.endpoints.getChapter.initiate(chapterId));
      let pagesRequest;
      try {
        const chapter = await chapterRequest.unwrap();
        if (chapter.externalUrl) {
          dispatch(downloadChanged({ chapterId, download: { status: 'external' } }));
          return;
        }
        pagesRequest = dispatch(
          mangadexApi.endpoints.getAtHomeServer.initiate(chapterId, { forceRefetch: true }),
        );
        const { pageUrls } = await pagesRequest.unwrap();
        if (pageUrls.length === 0) {
          throw new Error('No pages');
        }
        const saved = await saveChapterPages(chapterId, pageUrls, (done) =>
          report(done, pageUrls.length),
        );
        dispatch(
          downloadSaved({
            ...target,
            ...saved,
            scanlationGroups: chapter.scanlationGroups,
          }),
        );
        dispatch(downloadSettled(chapterId));
      } catch {
        dispatch(downloadChanged({ chapterId, download: { status: 'failed' } }));
      } finally {
        chapterRequest.unsubscribe();
        pagesRequest?.unsubscribe();
      }
    },
    [dispatch, store],
  );

  const remove = useCallback(
    async (chapterId: string) => {
      await deleteChapterPages(chapterId);
      dispatch(downloadRemoved(chapterId));
    },
    [dispatch],
  );

  return { downloaded, active, download, remove };
}
