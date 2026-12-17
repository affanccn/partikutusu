import type { MetadataRoute } from 'next';
import {
  FLAG_CAPITAL_SOLO_MODES,
  HIGHER_LOWER_CATEGORIES_META,
  HIGHER_LOWER_MIXED_CATEGORY_ID,
} from '@parti/shared';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://partikutusu.vercel.app').replace(
    /\/+$/,
    '',
  );
  const now = new Date();

  return [
    {
      url: `${siteUrl}/backrooms`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/gokyuzu-parkuru`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${siteUrl}/yuksek-dusuk`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/yuksek-dusuk/${HIGHER_LOWER_MIXED_CATEGORY_ID}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    ...HIGHER_LOWER_CATEGORIES_META.map((cat) => ({
      url: `${siteUrl}/yuksek-dusuk/${cat.id}`,
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: 0.75,
    })),
    {
      url: `${siteUrl}/bayrak-baskent`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...FLAG_CAPITAL_SOLO_MODES.map((mod) => ({
      url: `${siteUrl}/bayrak-baskent/${mod}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
    {
      url: `${siteUrl}/gizlilik`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];
}
