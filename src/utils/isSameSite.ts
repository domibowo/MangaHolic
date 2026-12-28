/**
 * Hostname sengaja di-parse sendiri, bukan lewat `new URL().hostname`: versi
 * React Native membaca `https://spam.example/x@tappytoon.com` sebagai
 * `tappytoon.com`.
 */
function hostnameOf(url: string): string | null {
  // Authority berakhir di "/", "?", "#", atau "\" (WebView memperlakukan
  // "\" seperti "/").
  const authority = url.match(/^https?:\/\/([^/\\?#]*)/i)?.[1];
  if (!authority) {
    return null;
  }
  const host = authority.slice(authority.lastIndexOf('@') + 1);
  return host.replace(/:\d*$/, '').replace(/\.$/, '').toLowerCase() || null;
}

/** `tappytoon.com` dari `www.tappytoon.com`, `shueisha.co.jp` dari `mangaplus.shueisha.co.jp`. */
function siteDomain(hostname: string): string {
  const labels = hostname.split('.');
  const [secondLevel, topLevel] = labels.slice(-2);
  const hasSharedSuffix = topLevel?.length === 2 && /^(ac|co|com|go|ne|net|or|org)$/.test(secondLevel);
  return labels.slice(hasSharedSuffix ? -3 : -2).join('.');
}

/** Apakah `url` masih di situs yang sama dengan `siteUrl` (domainnya atau subdomainnya)? */
export function isSameSite(url: string, siteUrl: string): boolean {
  const host = hostnameOf(url);
  const siteHost = hostnameOf(siteUrl);
  if (!host || !siteHost) {
    return false;
  }
  const domain = siteDomain(siteHost);
  return host === domain || host.endsWith(`.${domain}`);
}
