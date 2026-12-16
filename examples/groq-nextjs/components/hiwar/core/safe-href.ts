/**
 * The URL if it is http(s), else nothing (T2.3). Sources open directly (D16) and Copy writes
 * them out as links (T2.4), so nothing else, `javascript:` above all, ever becomes a link.
 */
export function safeHref(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}
