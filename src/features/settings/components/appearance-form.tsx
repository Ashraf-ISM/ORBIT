'use client';

import * as React from 'react';
import { Monitor, Moon, Sun, Type } from 'lucide-react';
import { toast } from 'sonner';
import { useOrbitTheme } from '@/components/shared/theme-provider';
import { updateAppearanceAction } from '@/features/settings/server/actions';
import { cn } from '@/lib/utils/cn';
import type { TextScalePref } from '@/config/legal';
import type { ThemePref } from '@/types/database';

/**
 * Tri-state color theme + Display Text Size control in Settings -> Appearance.
 * Persists color theme to `orbit-theme` cookie + `user_settings.theme`,
 * and text scale to `orbit-text-scale` cookie + localStorage for instant mobile/desktop readability.
 */
export function AppearanceForm({ initialTheme }: { initialTheme: ThemePref }) {
  const { theme, resolvedSystem, setTheme, textScale, setTextScale } = useOrbitTheme();
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setTheme(initialTheme);
  }, [initialTheme, setTheme]);

  const themeOptions: Array<{
    value: ThemePref;
    label: string;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      value: 'system',
      label: `System (${resolvedSystem})`,
      detail: 'Follows your device theme automatically.',
      icon: Monitor,
    },
    {
      value: 'light',
      label: 'Light',
      detail: 'Clean daylight glass with crisp contrast.',
      icon: Sun,
    },
    {
      value: 'dark',
      label: 'Dark',
      detail: 'Low-glare cosmic dark glass for night comfort.',
      icon: Moon,
    },
  ];

  const textScaleOptions: Array<{
    value: TextScalePref;
    label: string;
    detail: string;
    sampleClass: string;
  }> = [
    {
      value: 'compact',
      label: 'Compact',
      detail: 'Higher information density (15 px desktop · 16 px mobile).',
      sampleClass: 'text-sm',
    },
    {
      value: 'comfortable',
      label: 'Comfortable (Default)',
      detail: 'Balanced readability tuned for Android phones (16 px · 17.5 px mobile).',
      sampleClass: 'text-base',
    },
    {
      value: 'large',
      label: 'Large',
      detail: 'Extra-large effortless reading (18 px desktop · 19.5 px mobile).',
      sampleClass: 'text-lg',
    },
  ];

  const handleSelectTheme = async (next: ThemePref) => {
    setTheme(next);
    setSaving(true);
    const res = await updateAppearanceAction({ theme: next });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Theme set to ${next}`);
  };

  const handleSelectTextScale = (next: TextScalePref) => {
    setTextScale(next);
    toast.success(`Text size set to ${next}`);
  };

  return (
    <div className="space-y-8">
      <fieldset className="space-y-3" disabled={saving}>
        <legend className="text-[0.9375rem] font-semibold text-text-primary">Color theme</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const checked = theme === opt.value;
            return (
              <label
                key={opt.value}
                className={cn(
                  'orbit-glass-subtle flex cursor-pointer flex-col gap-2 rounded-[14px] p-4 transition-all',
                  checked
                    ? 'orbit-nav-active text-text-primary'
                    : 'hover:border-[var(--glass-border-hover)]',
                )}
              >
                <div className="flex items-center justify-between">
                  <Icon
                    className={cn('h-5 w-5', checked ? 'text-primary dark:text-white' : 'text-text-secondary')}
                    aria-hidden="true"
                  />
                  <input
                    type="radio"
                    name="orbit-theme"
                    value={opt.value}
                    checked={checked}
                    onChange={() => void handleSelectTheme(opt.value)}
                    className="h-4 w-4 cursor-pointer"
                  />
                </div>
                <span className="text-[0.9375rem] font-semibold text-text-primary">{opt.label}</span>
                <span className="text-[0.8125rem] text-text-secondary">{opt.detail}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="flex items-center gap-2 text-[0.9375rem] font-semibold text-text-primary">
          <Type className="h-4 w-4 text-primary" aria-hidden="true" />
          Display text size (Mobile &amp; Desktop)
        </legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {textScaleOptions.map((opt) => {
            const checked = textScale === opt.value;
            return (
              <label
                key={opt.value}
                className={cn(
                  'orbit-glass-subtle flex cursor-pointer flex-col gap-2 rounded-[14px] p-4 transition-all',
                  checked
                    ? 'orbit-nav-active text-text-primary'
                    : 'hover:border-[var(--glass-border-hover)]',
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn('font-bold text-primary dark:text-indigo-200', opt.sampleClass)}>
                    Aa
                  </span>
                  <input
                    type="radio"
                    name="orbit-text-scale"
                    value={opt.value}
                    checked={checked}
                    onChange={() => handleSelectTextScale(opt.value)}
                    className="h-4 w-4 cursor-pointer"
                  />
                </div>
                <span className="text-[0.9375rem] font-semibold text-text-primary">{opt.label}</span>
                <span className="text-[0.8125rem] text-text-secondary">{opt.detail}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
