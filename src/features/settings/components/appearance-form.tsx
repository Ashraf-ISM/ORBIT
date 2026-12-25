'use client';

import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useOrbitTheme } from '@/components/shared/theme-provider';
import { updateAppearanceAction } from '@/features/settings/server/actions';
import { cn } from '@/lib/utils/cn';
import type { ThemePref } from '@/types/database';

/**
 * Tri-state appearance control in Settings following Modern Web Guidance:
 * Exposes System (with currently resolved OS scheme), Light, and Dark,
 * persisting to both `orbit-theme` cookie and `user_settings.theme`.
 */
export function AppearanceForm({ initialTheme }: { initialTheme: ThemePref }) {
  const { theme, resolvedSystem, setTheme } = useOrbitTheme();
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    setTheme(initialTheme);
  }, [initialTheme, setTheme]);

  const options: Array<{
    value: ThemePref;
    label: string;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      value: 'system',
      label: `System (Currently ${resolvedSystem})`,
      detail: 'Follows your operating system color scheme automatically.',
      icon: Monitor,
    },
    {
      value: 'light',
      label: 'Light',
      detail: 'Clean daylight canvas with crisp surface contrast.',
      icon: Sun,
    },
    {
      value: 'dark',
      label: 'Dark',
      detail: 'Low-glare dark surfaces tuned for comfortable night work.',
      icon: Moon,
    },
  ];

  const handleSelect = async (next: ThemePref) => {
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

  return (
    <fieldset className="space-y-3" disabled={saving}>
      <legend className="text-[0.875rem] font-medium text-text-primary">Color theme</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((opt) => {
          const Icon = opt.icon;
          const checked = theme === opt.value;
          return (
            <label
              key={opt.value}
              className={cn(
                'flex cursor-pointer flex-col gap-2 rounded-[14px] border p-4 transition-colors',
                checked
                  ? 'border-primary bg-primary-soft/60'
                  : 'border-border bg-surface hover:border-border-strong',
              )}
            >
              <div className="flex items-center justify-between">
                <Icon
                  className={cn('h-5 w-5', checked ? 'text-primary' : 'text-text-secondary')}
                  aria-hidden="true"
                />
                <input
                  type="radio"
                  name="orbit-theme"
                  value={opt.value}
                  checked={checked}
                  onChange={() => void handleSelect(opt.value)}
                  className="h-4 w-4 cursor-pointer"
                />
              </div>
              <span className="text-[0.875rem] font-semibold text-text-primary">{opt.label}</span>
              <span className="text-[0.75rem] text-text-secondary">{opt.detail}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
