/**
 * Resolves root-relative asset paths (/assets/... or /src/assets/...) against
 * Vite's configured BASE_URL so assets work both at root (/) and under a
 * GitLab Pages project subpath (e.g. /synape-ci/).
 */
export function resolveAssetUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  const base = import.meta.env.BASE_URL || '/';
  if (base === '/') {
    return trimmed;
  }

  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (trimmed.startsWith(normalizedBase)) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${normalizedBase}${trimmed.slice(1)}`;
  }

  return `${normalizedBase}${trimmed}`;
}
