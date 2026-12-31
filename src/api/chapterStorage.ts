// Unduhan halaman chapter ke penyimpanan app (DECISIONS.md #032). Ada di api/
// karena mengambil file lewat network.
import {
  DocumentDirectoryPath,
  downloadFile,
  mkdir,
  readDir,
  unlink,
} from '@dr.pogodin/react-native-fs';

const chapterDirectory = (chapterId: string) => `chapters/${chapterId}`;

/** URI untuk `<Image>` dari path relatif yang disimpan. */
export const localPageUri = (relativePath: string) =>
  `file://${DocumentDirectoryPath}/${relativePath}`;

export async function deleteChapterPages(chapterId: string) {
  // Folder yang sudah tidak ada bukan masalah.
  await unlink(`${DocumentDirectoryPath}/${chapterDirectory(chapterId)}`).catch(() => {});
}

/**
 * Menyimpan semua halaman, satu per satu. Gagal satu halaman = semua dihapus,
 * supaya tidak ada chapter setengah jadi.
 */
export async function saveChapterPages(
  chapterId: string,
  pageUrls: string[],
  onProgress: (done: number) => void,
) {
  const directory = chapterDirectory(chapterId);
  // File yang bisa diunduh ulang tidak boleh ikut backup iCloud.
  await mkdir(`${DocumentDirectoryPath}/${directory}`, { NSURLIsExcludedFromBackupKey: true });

  const files: string[] = [];
  let bytes = 0;
  try {
    for (const [index, url] of pageUrls.entries()) {
      const extension = url.slice(url.lastIndexOf('.'));
      const file = `${directory}/${String(index + 1).padStart(3, '0')}${extension}`;
      const result = await downloadFile({
        fromUrl: url,
        toFile: `${DocumentDirectoryPath}/${file}`,
      }).promise;
      if (result.statusCode !== 200) {
        throw new Error(`Page ${index + 1}: ${result.statusCode}`);
      }
      files.push(file);
      bytes += result.bytesWritten;
      onProgress(files.length);
    }
  } catch (error) {
    await deleteChapterPages(chapterId);
    throw error;
  }
  return { files, bytes };
}

/** Menghapus folder chapter yang tidak dikenali `isKnown`. */
export async function deleteUnknownChapterPages(isKnown: (chapterId: string) => boolean) {
  // Folder `chapters` belum ada sebelum unduhan pertama.
  const folders = await readDir(`${DocumentDirectoryPath}/chapters`).catch(() => []);
  for (const { name } of folders) {
    // Ditanya per folder, saat itu juga: unduhan baru bisa saja sudah mulai.
    if (!isKnown(name)) {
      await deleteChapterPages(name);
    }
  }
}
