/* global jest */
// File system di memori: cukup untuk tahu file apa yang ditulis dan dihapus.
const files = new Set();

module.exports = {
  __esModule: true,
  __files: files,
  DocumentDirectoryPath: '/docs',
  mkdir: jest.fn(async () => {}),
  readDir: jest.fn(async (path) => {
    const names = [...files]
      .filter((file) => file.startsWith(`${path}/`))
      .map((file) => file.slice(path.length + 1).split('/')[0]);
    return [...new Set(names)].map((name) => ({ name, path: `${path}/${name}` }));
  }),
  unlink: jest.fn(async (path) => {
    for (const file of files) {
      if (file.startsWith(`${path}/`)) {
        files.delete(file);
      }
    }
  }),
  downloadFile: jest.fn(({ toFile }) => {
    files.add(toFile);
    return { jobId: 1, promise: Promise.resolve({ jobId: 1, statusCode: 200, bytesWritten: 1000 }) };
  }),
};
