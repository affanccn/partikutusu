const DEFAULT_SITE_URL = 'https://vopika.com';

export function resolveSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (!raw || /partikutusu\.vercel\.app/i.test(raw)) {
    return DEFAULT_SITE_URL;
  }
  return raw;
}
