import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site-url';

/** Public pages can be indexed. The signed-in app and the hiring screens are private. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/app', '/company', '/api/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
