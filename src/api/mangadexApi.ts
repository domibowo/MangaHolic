import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query/react';

import type {
  Author,
  Chapter,
  ChapterPages,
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

    getMangaFeed: builder.query<Chapter[], { mangaId: string; translatedLanguage?: string }>({
      query: ({ mangaId, translatedLanguage = 'en' }) =>
        `/manga/${mangaId}/feed${buildMangaDexQuery({
          'translatedLanguage[]': [translatedLanguage],
          'order[chapter]': 'asc',
        })}`,
      transformResponse: (response: RawCollectionResponse<RawChapter>) =>
        response.data.map(mapChapter),
      transformErrorResponse: normalizeError,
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
  useGetMangaByIdsQuery,
  useGetMangaDetailQuery,
  useGetMangaFeedQuery,
  useGetChapterQuery,
  useGetMangaAggregateQuery,
  useGetAtHomeServerQuery,
  useGetCoverFileNameQuery,
  useGetMangaTagsQuery,
  useGetAuthorQuery,
} = mangadexApi;
