/**
 * Search-engine hints for the public site.
 *
 * index.html ships one <link rel="canonical"> pointing at the homepage, and
 * this is a single-page app — so without a correction every route (Brands,
 * Creators, the legal pages) would tell Google "I am a copy of the
 * homepage", and they would never be indexed in their own right. Each
 * public page now names itself; anything else (dashboard, login, shared
 * links) carries no canonical at all rather than a wrong one.
 *
 * Keep INDEXABLE in step with public/sitemap.xml.
 */
export const SITE_ORIGIN = 'https://withsignal.agency';
export const INDEXABLE = ['/', '/brands', '/creators', '/privacy', '/terms', '/cookies'] as const;

/** The canonical URL for a path, or null if the page should not claim one. */
export function canonicalFor(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return (INDEXABLE as readonly string[]).includes(clean) ? SITE_ORIGIN + (clean === '/' ? '/' : clean) : null;
}

export function syncCanonical(pathname: string): void {
  const href = canonicalFor(pathname);
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    link?.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.rel = 'canonical';
    document.head.appendChild(link);
  }
  link.href = href;
  document.head.querySelector('meta[property="og:url"]')?.setAttribute('content', href);
}
