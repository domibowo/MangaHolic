import type { AggregateVolume } from '../types/manga';

export interface ChapterRow {
  id: string;
  /** Id untuk chapter bernomor sama dari grup lain. */
  otherIds: string[];
  label: string;
  isUnavailable: boolean;
  number: number;
}

/**
 * Terbaru dulu, menurut nomor chapter saja. Urutan per volume tidak bisa
 * dipakai: chapter terbaru biasanya belum punya volume (`none`).
 */
export function flattenChapters(volumes: AggregateVolume[]): ChapterRow[] {
  const rows: ChapterRow[] = [];
  for (const volume of volumes) {
    for (const chapter of volume.chapters) {
      const number = parseFloat(chapter.chapter);
      rows.push({
        id: chapter.id,
        otherIds: chapter.otherIds,
        label:
          volume.volume === 'none'
            ? `Chapter ${chapter.chapter}`
            : `Vol. ${volume.volume} Ch. ${chapter.chapter}`,
        isUnavailable: chapter.isUnavailable,
        // Tanpa nomor (oneshot) dianggap paling awal.
        number: Number.isNaN(number) ? -1 : number,
      });
    }
  }
  return rows.sort((a, b) => b.number - a.number);
}

export function findChapter(rows: ChapterRow[], chapterId: string): ChapterRow | undefined {
  return rows.find((row) => row.id === chapterId || row.otherIds.includes(chapterId));
}

/**
 * Chapter yang sedang dibuka beserta tetangganya yang bisa dibaca. `rows`
 * harus terbaru dulu (hasil `flattenChapters`).
 */
export function adjacentChapters(rows: ChapterRow[], chapterId: string) {
  const current = findChapter(rows, chapterId);
  if (!current) {
    return { current, previous: undefined, next: undefined };
  }
  const index = rows.indexOf(current);
  return {
    current,
    next: rows.slice(0, index).reverse().find((row) => !row.isUnavailable),
    previous: rows.slice(index + 1).find((row) => !row.isUnavailable),
  };
}
