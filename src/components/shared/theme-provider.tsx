'use client';

import * as React from 'react';
import {
  TEXT_SCALE_COOKIE_NAME,
  THEME_COOKIE_NAME,
  type TextScalePref,
} from '@/config/legal';
import type { ThemePref } from '@/types/database';

interface ThemeContextValue {
  theme: ThemePref;
  resolvedSystem: 'light' | 'dark';
  setTheme: (theme: ThemePref) => void;
  textScale: TextScalePref;
  setTextScale: (scale: TextScalePref) => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

function applyThemeToDocument(theme: ThemePref) {
  const metaContent = theme === 'system' ? 'light dark' : theme;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }
  meta.content = metaContent;

  const root = document.documentElement;
  if (theme === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', theme);
  }
}

function applyTextScaleToDocument(scale: TextScalePref) {
  const root = document.documentElement;
  if (scale === 'comfortable') {
    root.removeAttribute('data-text-scale');
  } else {
    root.setAttribute('data-text-scale', scale);
  }
}

export function ThemeProvider({
  initialTheme,
  initialTextScale = 'comfortable',
  children,
}: {
  initialTheme: ThemePref;
  initialTextScale?: TextScalePref;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = React.useState<ThemePref>(initialTheme);
  const [textScale, setTextScaleState] = React.useState<TextScalePref>(initialTextScale);
  const [resolvedSystem, setResolvedSystem] = React.useState<'light' | 'dark'>('light');

  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setResolvedSystem(mq.matches ? 'dark' : 'light');
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  React.useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  React.useEffect(() => {
    applyTextScaleToDocument(textScale);
  }, [textScale]);

  // Cross-tab synchronization
  React.useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_COOKIE_NAME) {
        const next = e.newValue;
        if (next === 'light' || next === 'dark') {
          setThemeState(next);
        } else {
          setThemeState('system');
        }
      } else if (e.key === TEXT_SCALE_COOKIE_NAME) {
        const next = e.newValue;
        if (next === 'compact' || next === 'large') {
          setTextScaleState(next);
        } else {
          setTextScaleState('comfortable');
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = React.useCallback((next: ThemePref) => {
    setThemeState(next);
    applyThemeToDocument(next);
    const maxAge = 60 * 60 * 24 * 365;
    document.cookie = `${THEME_COOKIE_NAME}=${next}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
    try {
      if (next === 'system') {
        window.localStorage.removeItem(THEME_COOKIE_NAME);
      } else {
        window.localStorage.setItem(THEME_COOKIE_NAME, next);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setTextScale = React.useCallback((next: TextScalePref) => {
    setTextScaleState(next);
    applyTextScaleToDocument(next);
    const maxAge = 60 * 60 * 24 * 365;
    document.cookie = `${TEXT_SCALE_COOKIE_NAME}=${next}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
    try {
      if (next === 'comfortable') {
        window.localStorage.removeItem(TEXT_SCALE_COOKIE_NAME);
      } else {
        window.localStorage.setItem(TEXT_SCALE_COOKIE_NAME, next);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const value = React.useMemo(
    () => ({ theme, resolvedSystem, setTheme, textScale, setTextScale }),
    [theme, resolvedSystem, setTheme, textScale, setTextScale],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useOrbitTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useOrbitTheme must be used within ThemeProvider');
  }
  return ctx;
}
