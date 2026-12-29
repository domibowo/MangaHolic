/** Umur sebuah waktu ISO dalam bentuk pendek, mis. "2h ago". */
export function formatTimeAgo(iso: string, now: number = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK_MS = 7 * 24 * 3600_000;

/** Yang belum seminggu ditulis sebagai umur, selebihnya tanggal, mis. "Dec 13, 2020". */
export function formatReleaseDate(iso: string, now: number = Date.now()): string {
  const date = new Date(iso);
  if (now - date.getTime() < WEEK_MS) {
    return formatTimeAgo(iso, now);
  }
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}
