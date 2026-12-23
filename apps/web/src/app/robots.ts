import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://veylo.app').replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/gizlilik'],
        disallow: ['/oda/'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
