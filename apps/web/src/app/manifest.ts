import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'HireFlow',
    short_name: 'HireFlow',
    description: 'Track every job you apply for, and hire with your team.',
    start_url: '/app',
    display: 'standalone',
    background_color: '#131518',
    theme_color: '#131518',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
