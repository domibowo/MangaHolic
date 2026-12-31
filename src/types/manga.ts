export type MangaStatus = 'ongoing' | 'completed' | 'hiatus' | 'cancelled';

export interface Tag {
  id: string;
  name: string;
  group: string;
}

export interface Author {
  id: string;
  name: string;
}

export interface MangaListItem {
  id: string;
  title: string;
  coverUrl: string | null;
  status: MangaStatus;
  tags: Tag[];
}

export interface Manga extends MangaListItem {
  description: string;
  authors: Author[];
  artists: Author[];
}

export interface Chapter {
  id: string;
  chapter: string | null;
  title: string | null;
  translatedLanguage: string;
  publishAt: string;
  /** Chapter tidak punya halaman di MangaDex — dibaca via link eksternal (mis. MangaPlus/Viz), bukan `/at-home/server`. */
  externalUrl: string | null;
  pageCount: number;
  /**
   * Nama grup scanlation. Wajib ditampilkan saat chapter dibaca (kebijakan
   * MangaDex). Hanya terisi kalau request memakai `includes[]=scanlation_group`.
   */
  scanlationGroups: string[];
}

/** Satu baris feed chapter terbaru; data manganya diambil terpisah. */
export interface LatestChapter {
  mangaId: string;
  chapter: string | null;
  /** Kapan chapter bisa dibaca (ISO 8601). */
  readableAt: string;
}

export interface AggregateChapter {
  chapter: string;
  id: string;
  otherIds: string[];
  count: number;
  isUnavailable: boolean;
}

export interface AggregateVolume {
  volume: string;
  chapters: AggregateChapter[];
}

export interface ChapterPages {
  chapterId: string;
  /** URL halaman kualitas penuh, sudah dirakit `${baseUrl}/data/{hash}/{file}` — siap dipakai langsung sebagai <Image> source. */
  pageUrls: string[];
  /** URL halaman data-saver (kompresi lebih tinggi), untuk mode hemat data. */
  pageUrlsDataSaver: string[];
}

/** Chapter yang halamannya tersimpan di HP, cukup untuk dibaca tanpa internet. */
export interface DownloadedChapter {
  chapterId: string;
  mangaId: string;
  mangaTitle: string;
  chapterLabel: string;
  /** Untuk urutan chapter sebelum/sesudah saat daftar chapter tidak bisa dimuat. */
  chapterNumber: number;
  scanlationGroups: string[];
  /** Path relatif terhadap folder dokumen app, urut halaman. */
  files: string[];
  bytes: number;
}
