/**
 * Canonical OKLCH design tokens for ORBIT (docs/design/05-design-system.md).
 * Consumed by automated WCAG 2.2 AA contrast verification tests (`tests/unit/design-tokens.test.ts`).
 */
export interface OklchColor {
  l: number;
  c: number;
  h: number;
}

export interface ThemePalette {
  background: OklchColor;
  surface: OklchColor;
  surfaceRaised: OklchColor;
  surfaceSunken: OklchColor;
  border: OklchColor;
  borderStrong: OklchColor;
  textPrimary: OklchColor;
  textSecondary: OklchColor;
  textTertiary: OklchColor;
  primary: OklchColor;
  primaryForeground: OklchColor;
  primarySoft: OklchColor;
  accentAi: OklchColor;
  accentAiForeground: OklchColor;
  accentAiSoft: OklchColor;
  success: OklchColor;
  successForeground: OklchColor;
  successSoft: OklchColor;
  warning: OklchColor;
  warningForeground: OklchColor;
  warningSoft: OklchColor;
  danger: OklchColor;
  dangerForeground: OklchColor;
  dangerSoft: OklchColor;
  info: OklchColor;
  infoForeground: OklchColor;
  infoSoft: OklchColor;
}

export const LIGHT_TOKENS: ThemePalette = {
  background: { l: 0.985, c: 0.002, h: 260 },
  surface: { l: 1.0, c: 0.0, h: 0 },
  surfaceRaised: { l: 1.0, c: 0.0, h: 0 },
  surfaceSunken: { l: 0.962, c: 0.003, h: 260 },
  border: { l: 0.9, c: 0.006, h: 260 },
  borderStrong: { l: 0.62, c: 0.01, h: 260 }, // >= 3:1 non-text input boundary on surface
  textPrimary: { l: 0.21, c: 0.01, h: 260 },
  textSecondary: { l: 0.43, c: 0.012, h: 260 },
  textTertiary: { l: 0.5, c: 0.01, h: 260 }, // Tightened from 0.56 -> passes AA >= 4.5:1 on both surface & background
  primary: { l: 0.5, c: 0.19, h: 265 },
  primaryForeground: { l: 0.99, c: 0.0, h: 0 },
  primarySoft: { l: 0.945, c: 0.03, h: 265 },
  accentAi: { l: 0.5, c: 0.2, h: 300 },
  accentAiForeground: { l: 0.99, c: 0.0, h: 0 },
  accentAiSoft: { l: 0.945, c: 0.032, h: 300 },
  success: { l: 0.48, c: 0.14, h: 152 },
  successForeground: { l: 0.99, c: 0.0, h: 0 },
  successSoft: { l: 0.945, c: 0.03, h: 152 },
  warning: { l: 0.52, c: 0.14, h: 70 },
  warningForeground: { l: 0.99, c: 0.0, h: 0 },
  warningSoft: { l: 0.955, c: 0.035, h: 80 },
  danger: { l: 0.52, c: 0.19, h: 25 },
  dangerForeground: { l: 0.99, c: 0.0, h: 0 },
  dangerSoft: { l: 0.95, c: 0.03, h: 25 },
  info: { l: 0.49, c: 0.13, h: 230 },
  infoForeground: { l: 0.99, c: 0.0, h: 0 },
  infoSoft: { l: 0.945, c: 0.028, h: 230 },
};

export const DARK_TOKENS: ThemePalette = {
  background: { l: 0.155, c: 0.006, h: 260 },
  surface: { l: 0.205, c: 0.008, h: 260 },
  surfaceRaised: { l: 0.245, c: 0.01, h: 260 },
  surfaceSunken: { l: 0.13, c: 0.005, h: 260 },
  border: { l: 0.3, c: 0.01, h: 260 },
  borderStrong: { l: 0.52, c: 0.012, h: 260 }, // >= 3:1 non-text input boundary on dark surface
  textPrimary: { l: 0.96, c: 0.004, h: 260 },
  textSecondary: { l: 0.78, c: 0.01, h: 260 },
  textTertiary: { l: 0.68, c: 0.01, h: 260 },
  primary: { l: 0.7, c: 0.15, h: 265 },
  primaryForeground: { l: 0.16, c: 0.02, h: 265 },
  primarySoft: { l: 0.28, c: 0.06, h: 265 },
  accentAi: { l: 0.73, c: 0.15, h: 300 },
  accentAiForeground: { l: 0.16, c: 0.02, h: 300 },
  accentAiSoft: { l: 0.28, c: 0.06, h: 300 },
  success: { l: 0.73, c: 0.14, h: 152 },
  successForeground: { l: 0.16, c: 0.02, h: 152 },
  successSoft: { l: 0.27, c: 0.05, h: 152 },
  warning: { l: 0.78, c: 0.13, h: 75 },
  warningForeground: { l: 0.17, c: 0.02, h: 75 },
  warningSoft: { l: 0.28, c: 0.05, h: 75 },
  danger: { l: 0.72, c: 0.16, h: 25 },
  dangerForeground: { l: 0.16, c: 0.02, h: 25 },
  dangerSoft: { l: 0.28, c: 0.06, h: 25 },
  info: { l: 0.73, c: 0.12, h: 230 },
  infoForeground: { l: 0.16, c: 0.02, h: 230 },
  infoSoft: { l: 0.27, c: 0.05, h: 230 },
};

export const CHART_TOKENS_LIGHT: readonly OklchColor[] = [
  { l: 0.52, c: 0.18, h: 265 }, // indigo
  { l: 0.54, c: 0.12, h: 185 }, // teal
  { l: 0.62, c: 0.15, h: 72 }, // amber
  { l: 0.55, c: 0.18, h: 10 }, // rose
  { l: 0.54, c: 0.18, h: 305 }, // violet
  { l: 0.56, c: 0.14, h: 132 }, // lime
  { l: 0.56, c: 0.13, h: 230 }, // sky
  { l: 0.5, c: 0.03, h: 255 }, // slate
];

export const CHART_TOKENS_DARK: readonly OklchColor[] = [
  { l: 0.72, c: 0.15, h: 265 },
  { l: 0.73, c: 0.12, h: 185 },
  { l: 0.78, c: 0.14, h: 75 },
  { l: 0.72, c: 0.15, h: 12 },
  { l: 0.74, c: 0.15, h: 305 },
  { l: 0.75, c: 0.13, h: 132 },
  { l: 0.75, c: 0.12, h: 230 },
  { l: 0.7, c: 0.03, h: 255 },
];
