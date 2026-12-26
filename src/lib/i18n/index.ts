/**
 * Lightweight Internationalization (i18n) & Locale Formatting Foundation (Phase 8).
 * Supports English (India, US, UK) and Hindi (hi-IN — supporting India DPDP Eighth Schedule readiness).
 */

export type SupportedLocale = 'en-IN' | 'hi-IN' | 'en-US' | 'en-GB';

export const SUPPORTED_LOCALES: ReadonlyArray<{
  code: SupportedLocale;
  label: string;
  nativeLabel: string;
  defaultCurrency: string;
}> = [
  { code: 'en-IN', label: 'English (India)', nativeLabel: 'English (India)', defaultCurrency: 'INR' },
  { code: 'hi-IN', label: 'Hindi (India)', nativeLabel: 'हिन्दी (भारत)', defaultCurrency: 'INR' },
  { code: 'en-US', label: 'English (United States)', nativeLabel: 'English (US)', defaultCurrency: 'USD' },
  { code: 'en-GB', label: 'English (United Kingdom)', nativeLabel: 'English (UK)', defaultCurrency: 'GBP' },
];

export type UiMessageKey =
  | 'greeting.morning'
  | 'greeting.afternoon'
  | 'greeting.evening'
  | 'nav.dashboard'
  | 'nav.finance'
  | 'nav.planner'
  | 'nav.growth'
  | 'nav.vault'
  | 'nav.career'
  | 'nav.journal'
  | 'nav.ai'
  | 'nav.analytics'
  | 'nav.settings'
  | 'privacy.aiDisclaimer'
  | 'common.save'
  | 'common.cancel';

const EN_MESSAGES: Record<UiMessageKey, string> = {
  'greeting.morning': 'Good morning',
  'greeting.afternoon': 'Good afternoon',
  'greeting.evening': 'Good evening',
  'nav.dashboard': 'Dashboard',
  'nav.finance': 'Finance',
  'nav.planner': 'Planner',
  'nav.growth': 'Growth',
  'nav.vault': 'Vault',
  'nav.career': 'Career',
  'nav.journal': 'Journal',
  'nav.ai': 'ORBIT AI',
  'nav.analytics': 'Analytics',
  'nav.settings': 'Settings',
  'privacy.aiDisclaimer': 'AI outputs may contain errors and are not professional financial or medical advice.',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
};

const HI_MESSAGES: Record<UiMessageKey, string> = {
  'greeting.morning': 'सुप्रभात',
  'greeting.afternoon': 'नमस्कार',
  'greeting.evening': 'शुभ संध्या',
  'nav.dashboard': 'डैशबोर्ड',
  'nav.finance': 'वित्त',
  'nav.planner': 'योजनाकार',
  'nav.growth': 'प्रगति',
  'nav.vault': 'वॉल्ट',
  'nav.career': 'करियर',
  'nav.journal': 'डायरी',
  'nav.ai': 'ORBIT AI',
  'nav.analytics': 'विश्लेषण',
  'nav.settings': 'सेटिंग्स',
  'privacy.aiDisclaimer': 'AI के उत्तरों में त्रुटियां हो सकती हैं; यह पेशेवर वित्तीय या चिकित्सा सलाह नहीं है।',
  'common.save': 'सहेजें',
  'common.cancel': 'रद्द करें',
};

export function normalizeLocale(raw: string | null | undefined): SupportedLocale {
  if (raw === 'hi-IN' || raw === 'en-US' || raw === 'en-GB' || raw === 'en-IN') {
    return raw;
  }
  return 'en-IN';
}

export function translateUi(key: UiMessageKey, locale: string | null | undefined): string {
  const normalized = normalizeLocale(locale);
  if (normalized === 'hi-IN') {
    return HI_MESSAGES[key] ?? EN_MESSAGES[key];
  }
  return EN_MESSAGES[key];
}

export function formatLocalizedNumber(value: number, locale: string | null | undefined): string {
  const normalized = normalizeLocale(locale);
  return new Intl.NumberFormat(normalized).format(value);
}

export function formatLocalizedDate(
  date: Date,
  locale: string | null | undefined,
  timezone = 'Asia/Kolkata',
): string {
  const normalized = normalizeLocale(locale);
  return new Intl.DateTimeFormat(normalized, {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
