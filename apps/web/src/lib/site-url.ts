/**
 * The public address of the site. Vercel sets VERCEL_PROJECT_PRODUCTION_URL on every build, so
 * no setting of our own is needed. Locally it falls back to the dev server.
 */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : 'http://localhost:3000';
