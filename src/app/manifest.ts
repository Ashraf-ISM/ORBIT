import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ORBIT — Your Personal Operating System',
    short_name: 'ORBIT',
    description:
      'One intelligent workspace to organize your money, time, goals, knowledge, and personal growth.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#f8f9fc',
    theme_color: '#4652d6',
    orientation: 'portrait-primary',
    categories: ['productivity', 'finance', 'lifestyle'],
    icons: [
      {
        src: '/icons/orbit-icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/orbit-maskable.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
