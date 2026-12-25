import { describe, expect, it } from 'vitest';
import { DARK_TOKENS, LIGHT_TOKENS, type OklchColor, type ThemePalette } from '@/config/tokens';

/**
 * Converts OKLCH to linear sRGB and WCAG 2.1/2.2 relative luminance.
 */
function oklchToLinearRgb({ l, c, h }: OklchColor): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const r = Math.min(1, Math.max(0, 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3));
  const g = Math.min(1, Math.max(0, -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3));
  const bl = Math.min(1, Math.max(0, -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3));

  return [r, g, bl];
}

function relativeLuminance(color: OklchColor): number {
  const [r, g, b] = oklchToLinearRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: OklchColor, bg: OklchColor): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertPalettePassesWcag(name: string, p: ThemePalette) {
  describe(`${name} theme WCAG 2.2 AA contrast`, () => {
    it('passes AAA (>= 7:1) for primary text on surface and background', () => {
      expect(contrastRatio(p.textPrimary, p.surface)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(p.textPrimary, p.background)).toBeGreaterThanOrEqual(7);
    });

    it('passes AA (>= 4.5:1) for secondary and tertiary text on surface and background', () => {
      expect(contrastRatio(p.textSecondary, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textSecondary, p.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textTertiary, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textTertiary, p.background)).toBeGreaterThanOrEqual(4.5);
    });

    it('passes AA (>= 4.5:1) for all semantic buttons & badges', () => {
      expect(contrastRatio(p.primaryForeground, p.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentAiForeground, p.accentAi)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.successForeground, p.success)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.warningForeground, p.warning)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.dangerForeground, p.danger)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.infoForeground, p.info)).toBeGreaterThanOrEqual(4.5);
    });

    it('passes AA (>= 4.5:1) for semantic accents on soft surfaces', () => {
      expect(contrastRatio(p.primary, p.primarySoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentAi, p.accentAiSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.success, p.successSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.danger, p.dangerSoft)).toBeGreaterThanOrEqual(4.5);
    });

    it('passes WCAG 1.4.11 (>= 3:1) non-text contrast for input borders on surface', () => {
      expect(contrastRatio(p.borderStrong, p.surface)).toBeGreaterThanOrEqual(3);
    });
  });
}

assertPalettePassesWcag('Light', LIGHT_TOKENS);
assertPalettePassesWcag('Dark', DARK_TOKENS);
