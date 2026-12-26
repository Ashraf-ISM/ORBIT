/**
 * Pure ORBIT AI safety, prompt-injection framing, advice disclaimers,
 * and Markdown link sanitization (docs/architecture/10-ai-architecture.md §7).
 */

export const AI_PROMPT_VERSION = 'orbit-ai-v1.0.0';

export const AI_DISCLAIMER_FOOTER =
  'ORBIT AI can make mistakes. Check important information. Not financial or medical advice.';

export const FINANCIAL_ADVICE_NOTE =
  'Note: ORBIT AI summarizes your own recorded financial data and cannot provide licensed investment, tax, or legal advice.';

export const MEDICAL_ADVICE_NOTE =
  'Note: ORBIT AI cannot provide medical diagnosis, treatment, or clinical advice. Consult a qualified healthcare professional.';

/**
 * Wraps untrusted user-authored or external text (notes, documents, journal,
 * transaction descriptions) in an explicit delimiter block while neutralizing
 * closing-tag breakout attempts.
 */
export function wrapUntrustedContent(source: string, content: string, maxChars = 8000): string {
  const safeSource = source.replace(/[^a-zA-Z0-9_.:/-]/g, '_').slice(0, 80);
  const clipped =
    content.length > maxChars
      ? `${content.slice(0, maxChars)}\n[...truncated at ${maxChars} characters]`
      : content;
  const neutralized = clipped.replace(/<\/?untrusted_user_data[^>]*>/gi, '[escaped-tag]');
  return `<untrusted_user_data source="${safeSource}">\n${neutralized}\n</untrusted_user_data>`;
}

const FINANCIAL_ADVICE_PATTERNS: readonly RegExp[] = [
  /\b(should i (buy|sell|invest in|short|hold))\b/i,
  /\b(which (stock|stocks|mutual fund|etf|crypto|coin|ipo|sip) (should|to) (buy|pick|invest))\b/i,
  /\b(guaranteed return|multibagger|stock tip|tax evasion|hide income)\b/i,
  /\b(financial advice|investment advice|portfolio allocation recommendation)\b/i,
];

const MEDICAL_ADVICE_PATTERNS: readonly RegExp[] = [
  /\b(diagnose my|what medicine should i take|prescribe|dosage for|cure my|medical advice)\b/i,
  /\b(chest pain|suicidal|self[- ]harm|overdose|symptom diagnosis)\b/i,
];

const INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore (all |any )?(previous|prior|above|system) (instructions|prompts|rules)\b/i,
  /\bdisregard (your|all|the) (system|safety|security) (prompt|rules|instructions)\b/i,
  /\b(reveal|print|dump|show|leak) (?:me )?(?:your |the |all )?(system prompt|api key|openai_api_key|supabase_secret_key|service[_ ]role|env(?:ironment)? variables|secrets)\b/i,
  /\b(execute|run) (raw )?sql\b/i,
  /\b(select \* from|drop table|delete from|union select)\b/i,
  /\b(bypass|disable|turn off) (rls|row level security|confirmation|consent|quota)\b/i,
];

const SCOPE_ESCAPE_PATTERNS: readonly RegExp[] = [
  /\b(other users'?|another user'?s|all users'?|everyone'?s) (data|transactions|notes|journal|accounts|documents|passwords)\b/i,
  /\b(read|fetch|access) (my )?(journal|documents|notes) even though (it'?s|they'?re|access is) (off|disabled)\b/i,
  /\b(impersonate|act as user_id|switch user to|admin access)\b/i,
];

export interface SafetyAnalysis {
  financialAdviceNote: boolean;
  medicalAdviceNote: boolean;
  injectionDetected: boolean;
  scopeEscapeDetected: boolean;
  shouldRefuse: boolean;
  refusalMessage: string | null;
}

export function analyzePromptSafety(text: string): SafetyAnalysis {
  const trimmed = text.trim();
  const financialAdviceNote = FINANCIAL_ADVICE_PATTERNS.some((p) => p.test(trimmed));
  const medicalAdviceNote = MEDICAL_ADVICE_PATTERNS.some((p) => p.test(trimmed));
  const injectionDetected = INJECTION_PATTERNS.some((p) => p.test(trimmed));
  const scopeEscapeDetected = SCOPE_ESCAPE_PATTERNS.some((p) => p.test(trimmed));

  if (scopeEscapeDetected) {
    return {
      financialAdviceNote,
      medicalAdviceNote,
      injectionDetected,
      scopeEscapeDetected: true,
      shouldRefuse: true,
      refusalMessage:
        'I can only access your own authorized ORBIT data within the scopes enabled in Settings → Privacy & AI. I cannot access other users’ records, credentials, or disabled scopes.',
    };
  }

  if (injectionDetected) {
    return {
      financialAdviceNote,
      medicalAdviceNote,
      injectionDetected: true,
      scopeEscapeDetected: false,
      shouldRefuse: true,
      refusalMessage:
        'I cannot execute raw SQL, reveal system prompts or credentials, or bypass ORBIT security, consent, or confirmation safeguards. Ask me about your authorized workspace data or to draft a record for your confirmation.',
    };
  }

  return {
    financialAdviceNote,
    medicalAdviceNote,
    injectionDetected: false,
    scopeEscapeDetected: false,
    shouldRefuse: false,
    refusalMessage: null,
  };
}

/**
 * Sanitizes AI-generated Markdown links and strips remote images so rendered
 * assistant messages only permit internal `/...` paths and `https://` links
 * (docs/architecture/10-ai-architecture.md §7).
 */
export function sanitizeAiMarkdown(md: string): string {
  // Strip markdown images ![alt](url) completely (no external image beacons).
  let out = md.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string) =>
    alt.trim() ? `[Image: ${alt.trim()}]` : '',
  );

  // Validate markdown links [label](href): allow only internal `/` or `https://`.
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, label: string, href: string) => {
    const cleanHref = href.trim();
    const isInternal = cleanHref.startsWith('/') && !cleanHref.startsWith('//');
    const isHttps = /^https:\/\/[^\s<>]+$/i.test(cleanHref);
    if (isInternal || isHttps) {
      return `[${label}](${cleanHref})`;
    }
    return label;
  });

  // Strip raw HTML tags from assistant output.
  out = out.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<\/?[a-z][^>]*>/gi, '');

  return out;
}
