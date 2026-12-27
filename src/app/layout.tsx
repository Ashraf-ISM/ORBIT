import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { cookies } from 'next/headers';
import { Toaster } from 'sonner';
import {
  TEXT_SCALE_COOKIE_NAME,
  THEME_COOKIE_NAME,
  type TextScalePref,
} from '@/config/legal';
import { ThemeProvider } from '@/components/shared/theme-provider';
import { PwaRegistrar } from '@/components/shared/pwa-registrar';
import type { ThemePref } from '@/types/database';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: {
    default: 'ORBIT — Your Personal Operating System',
    template: '%s | ORBIT',
  },
  description:
    'One intelligent workspace to organize your money, time, goals, knowledge, and personal growth.',
  applicationName: 'ORBIT',
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icons/orbit-icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ORBIT',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f7fc' },
    { media: '(prefers-color-scheme: dark)', color: '#0e142c' },
  ],
};

function parseThemeCookie(raw: string | undefined): ThemePref {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

function parseTextScaleCookie(raw: string | undefined): TextScalePref {
  if (raw === 'compact' || raw === 'comfortable' || raw === 'large') return raw;
  return 'comfortable';
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialTheme = parseThemeCookie(cookieStore.get(THEME_COOKIE_NAME)?.value);
  const initialTextScale = parseTextScaleCookie(cookieStore.get(TEXT_SCALE_COOKIE_NAME)?.value);
  const colorSchemeMeta = initialTheme === 'system' ? 'light dark' : initialTheme;

  return (
    <html
      lang="en"
      data-theme={initialTheme === 'system' ? undefined : initialTheme}
      data-text-scale={initialTextScale === 'comfortable' ? undefined : initialTextScale}
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content={colorSchemeMeta} />
      </head>
      <body className="min-h-dvh bg-background font-sans text-text-primary antialiased">
        <ThemeProvider initialTheme={initialTheme} initialTextScale={initialTextScale}>
          <PwaRegistrar />
          {children}
          <Toaster position="bottom-right" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
