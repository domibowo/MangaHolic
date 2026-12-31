import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query/react';

import type {
  Author,
  Chapter,
  ChapterPages,
  LatestChapter,
  Manga,
  MangaListItem,
  MangaStatus,
  Tag,
  AggregateVolume,
} from '../types/manga';
import { MANGADEX_PROXY_BASE_URL } from './config';
import { buildMangaDexQuery } from './queryString';
import {
  buildPageUrl,
  mapAggregate,
  mapAuthor,
  mapChapter,
  mapLatestChapters,
  mapManga,
  mapMangaListItem,
  mapTag,
  type RawAggregateResponse,
  type RawAtHomeServerResponse,
  type RawAuthor,
  type RawChapter,
  type RawManga,
  type RawTag,
} from './mangadexMappers';

interface RawCollectionResponse<T> {
  result: string;
  response: 'collection';
  data: T[];
  total: number;
}

export type MangaSort = 'followedCount' | 'rating' | 'latestUploadedChapter' | 'createdAt';

export interface MangaSearchArgs {
  title?: string;
  includedTags?: string[];
  /** Manga cukup cocok salah satu. */
  status?: MangaStatus[];
  /** Diabaikan saat `title` diisi. Default: paling banyak di-follow. */
  sort?: MangaSort;
}

interface MangaPage {
  items: MangaListItem[];
  total: number;
}

interface RawEntityResponse<T> {
  result: string;
  response: 'entity';
  data: T;
}

export interface NormalizedApiError {
  status: number | string;
  message: string;
}

function normalizeError(error: FetchBaseQueryError): NormalizedApiError {
  if (typeof error.status === 'number') {
    const data = error.data as { errors?: Array<{ detail?: string }> } | undefined;
    return {
      status: error.status,
      message: data?.errors?.[0]?.detail ?? `Request failed with status ${error.status}`,
    };
  }
  return {
    status: error.status,
    message: 'error' in error ? error.error : 'Unknown network error',
  };
}

/** Batas `limit` MangaDex per request di `/manga`. */
const MANGA_IDS_PER_REQUEST = 100;
const MANGA_PAGE_SIZE = 20;
/** Batas `limit` MangaDex per request di `/manga/{id}/feed`. */
const CHAPTERS_PER_REQUEST = 500;
/** Jumlah manga di rak "New chapters" (6 kolom x 2 baris). */
const LATEST_MANGA_COUNT = 12;
/** Satu manga sering upload beberapa chapter sekaligus, jadi ambil lebih banyak. */
const LATEST_CHAPTERS_FETCHED = 60;
/** Diambil lebih banyak dari yang tampil, karena yang sudah dikenal dibuang. */
const RECOMMENDATIONS_FETCHED = 40;
// MangaDex membatasi sekitar 5 request per detik, jadi pengecekan dibagi
// kelompok berjeda.
const CHECKS_PER_BATCH = 5;
const BATCH_PAUSE_MS = 1000;
/** MangaDex menolak request dengan `offset + limit` di atas ini. */
const MANGADEX_MAX_RESULTS = 10000;

export const mangadexApi = createApi({
  reducerPath: 'mangadexApi',
  baseQuery: fetchBaseQuery({
    baseUrl: MANGADEX_PROXY_BASE_URL,
  }),
  endpoints: (builder) => ({
    searchManga: builder.infiniteQuery<MangaPage, MangaSearchArgs, number>({
      infiniteQueryOptions: {
        initialPageParam: 0,
        getNextPageParam: (lastPage, _allPages, offset) => {
          const next = offset + MANGA_PAGE_SIZE;
          return next < Math.min(lastPage.total, MANGADEX_MAX_RESULTS) ? next : undefined;
        },
      },
      query: ({
        queryArg: { title, includedTags, status, sort = 'followedCount' },
        pageParam,
      }) => {
        // Urutan menurut tanggal mengangkat judul baru yang kebanyakan belum
        // punya chapter Inggris, padahal app cuma menampilkan chapter Inggris.
        const needsEnglish = sort === 'latestUploadedChapter' || sort === 'createdAt';
        return `/manga${buildMangaDexQuery({
          title,
          limit: MANGA_PAGE_SIZE,
          offset: pageParam,
          'includes[]': ['cover_art'],
          'includedTags[]': includedTags,
          'status[]': status,
          'availableTranslatedLanguage[]': needsEnglish ? ['en'] : undefined,
          // Tidak dikirim saat mencari judul: hasilnya urut relevansi bawaan.
          [`order[${sort}]`]: title ? undefined : 'desc',
        })}`;
      },
      transformResponse: (response: RawCollectionResponse<RawManga>) => ({
        items: response.data.map(mapMangaListItem),
        total: response.total,
      }),
      transformErrorResponse: normalizeError,
    }),

    // Rak "For you": manga paling banyak di-follow yang punya salah satu genre.
    getRecommendedManga: builder.query<MangaListItem[], string[]>({
      query: (genreIds) =>
        `/manga${buildMangaDexQuery({
          limit: RECOMMENDATIONS_FETCHED,
          'includes[]': ['cover_art'],
          'includedTags[]': genreIds,
          // Bawaan MangaDex "AND": harus punya semua genre.
          includedTagsMode: 'OR',
          'availableTranslatedLanguage[]': ['en'],
          'order[followedCount]': 'desc',
        })}`,
      transformResponse: (response: RawCollectionResponse<RawManga>) =>
        response.data.map(mapMangaListItem),
      transformErrorResponse: normalizeError,
    }),

    // Kandidat yang benar-benar punya chapter Inggris, urutan tetap, berhenti
    // begitu dapat `limit`. `availableTranslatedLanguage` saja tidak cukup:
    // judul yang chapternya diturunkan (mis. One-Punch Man) masih menandai "en".
    getMangaWithEnglishChapters: builder.query<string[], { mangaIds: string[]; limit: number }>({
      queryFn: async ({ mangaIds, limit }, _api, _extraOptions, baseQuery) => {
        const readable: string[] = [];
        for (let i = 0; i < mangaIds.length && readable.length < limit; i += CHECKS_PER_BATCH) {
          if (i > 0) {
            await new Promise<void>((resolve) => setTimeout(resolve, BATCH_PAUSE_MS));
          }
          const batch = mangaIds.slice(i, i + CHECKS_PER_BATCH);
          const results = await Promise.all(
            batch.map(async (mangaId) => {
              const { data, error } = await baseQuery(
                `/manga/${mangaId}/aggregate${buildMangaDexQuery({ 'translatedLanguage[]': ['en'] })}`,
              );
              // Gagal dicek = tetap ditampilkan, supaya rak tidak hilang hanya
              // karena jaringan atau kena batas request.
              const volumes = (data as { volumes?: object } | undefined)?.volumes;
              return error || Object.keys(volumes ?? {}).length > 0 ? mangaId : null;
            }),
          );
          readable.push(...results.filter((id): id is string => id !== null));
        }
        return { data: readable.slice(0, limit) };
      },
    }),

    getLatestChapters: builder.query<LatestChapter[], void>({
      query: () =>
        `/chapter${buildMangaDexQuery({
          limit: LATEST_CHAPTERS_FETCHED,
          'translatedLanguage[]': ['en'],
          'order[readableAt]': 'desc',
          // Bawaannya chapter terjadwal (belum bisa dibaca) ikut teratas.
          includeFutureUpdates: 0,
        })}`,
      transformResponse: (response: RawCollectionResponse<RawChapter>) =>
        mapLatestChapters(response.data, LATEST_MANGA_COUNT),
      transformErrorResponse: normalizeError,
    }),

    // Ambil beberapa manga sekaligus berdasar id (dipakai Library). Urutan
    // hasil MangaDex tidak mengikuti urutan `ids` — pemanggil yang mengurutkan.
    getMangaByIds: builder.query<MangaListItem[], string[]>({
      async queryFn(ids, _api, _extraOptions, baseQuery) {
        const items: MangaListItem[] = [];
        for (let start = 0; start < ids.length; start += MANGA_IDS_PER_REQUEST) {
          const batch = ids.slice(start, start + MANGA_IDS_PER_REQUEST);
          const result = await baseQuery(
            `/manga${buildMangaDexQuery({
              limit: batch.length,
              'ids[]': batch,
              'includes[]': ['cover_art'],
            })}`,
          );
          if (result.error) {
            return { error: result.error };
          }
          const response = result.data as RawCollectionResponse<RawManga>;
          items.push(...response.data.map(mapMangaListItem));
        }
        return { data: items };
      },
    }),

    getMangaDetail: builder.query<Manga, string>({
      query: (mangaId) =>
        `/manga/${mangaId}${buildMangaDexQuery({ 'includes[]': ['cover_art', 'author', 'artist'] })}`,
      transformResponse: (response: RawEntityResponse<RawManga>) => mapManga(response.data),
      transformErrorResponse: normalizeError,
    }),

    // `/aggregate` (sumber daftar chapter) tidak membawa tanggal, jadi diambil
    // dari `/feed`: id chapter -> `readableAt`, semua halaman.
    getChapterDates: builder.query<Record<string, string>, string>({
      async queryFn(mangaId, _api, _extraOptions, baseQuery) {
        const dates: Record<string, string> = {};
        let offset = 0;
        let total = 0;
        do {
          const result = await baseQuery(
            `/manga/${mangaId}/feed${buildMangaDexQuery({
              'translatedLanguage[]': ['en'],
              // Tanpa urutan tetap, isi antar halaman bisa bergeser.
              'order[createdAt]': 'asc',
              limit: CHAPTERS_PER_REQUEST,
              offset,
            })}`,
          );
          if (result.error) {
            return { error: result.error };
          }
          const response = result.data as RawCollectionResponse<RawChapter>;
          for (const chapter of response.data) {
            dates[chapter.id] = chapter.attributes.readableAt;
          }
          total = Math.min(response.total, MANGADEX_MAX_RESULTS);
          offset += CHAPTERS_PER_REQUEST;
        } while (offset < total);
        return { data: dates };
      },
    }),

    // Satu chapter saja. Dipakai Reader untuk cek `externalUrl` — feed cuma
    // mengembalikan 100 chapter pertama, jadi tidak bisa dipakai mencari.
    getChapter: builder.query<Chapter, string>({
      query: (chapterId) =>
        `/chapter/${chapterId}${buildMangaDexQuery({ 'includes[]': ['scanlation_group'] })}`,
      transformResponse: (response: RawEntityResponse<RawChapter>) => mapChapter(response.data),
      transformErrorResponse: normalizeError,
    }),

    getMangaAggregate: builder.query<AggregateVolume[], { mangaId: string; translatedLanguage?: string }>({
      query: ({ mangaId, translatedLanguage = 'en' }) =>
        `/manga/${mangaId}/aggregate${buildMangaDexQuery({ 'translatedLanguage[]': [translatedLanguage] })}`,
      transformResponse: (response: RawAggregateResponse) => mapAggregate(response),
      transformErrorResponse: normalizeError,
    }),

    getAtHomeServer: builder.query<ChapterPages, string>({
      query: (chapterId) => `/at-home/server/${chapterId}`,
      transformResponse: (response: RawAtHomeServerResponse, _meta, chapterId): ChapterPages => ({
        chapterId,
        pageUrls: response.chapter.data.map((fileName) =>
          buildPageUrl(response.baseUrl, response.chapter.hash, fileName, 'data'),
        ),
        pageUrlsDataSaver: response.chapter.dataSaver.map((fileName) =>
          buildPageUrl(response.baseUrl, response.chapter.hash, fileName, 'data-saver'),
        ),
      }),
      transformErrorResponse: normalizeError,
      // Token sesi sementara dari MangaDex — jangan cache lama di client.
      // Lihat AGENTS.md § api/ untuk detail kuirk ini.
      keepUnusedDataFor: 0,
    }),

    getCoverFileName: builder.query<string | null, string>({
      query: (coverId) => `/cover/${coverId}`,
      transformResponse: (response: RawEntityResponse<{ attributes: { fileName: string } }>) =>
        response.data.attributes.fileName ?? null,
      transformErrorResponse: normalizeError,
    }),

    getMangaTags: builder.query<Tag[], void>({
      query: () => '/manga/tag',
      transformResponse: (response: RawCollectionResponse<RawTag>) => response.data.map(mapTag),
      transformErrorResponse: normalizeError,
    }),

    getAuthor: builder.query<Author, string>({
      query: (authorId) => `/author/${authorId}`,
      transformResponse: (response: RawEntityResponse<RawAuthor>) => mapAuthor(response.data),
      transformErrorResponse: normalizeError,
    }),
  }),
});

export const {
  useSearchMangaInfiniteQuery,
  useGetLatestChaptersQuery,
  useGetMangaByIdsQuery,
  useGetRecommendedMangaQuery,
  useGetMangaWithEnglishChaptersQuery,
  useGetMangaDetailQuery,
  useGetChapterDatesQuery,
  useGetChapterQuery,
  useGetMangaAggregateQuery,
  useGetAtHomeServerQuery,
  useGetCoverFileNameQuery,
  useGetMangaTagsQuery,
  useGetAuthorQuery,
} = mangadexApi;
