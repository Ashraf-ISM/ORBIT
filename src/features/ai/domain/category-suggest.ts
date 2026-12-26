import type { CashflowKind } from '@/types/database';
import { parseNaturalLanguageTransaction } from '@/features/ai/domain/nl-transaction';

/**
 * Pure finance category suggestion engine (ADR-10 item 5, F-02).
 * Matches past user transactions by normalized merchant tokens first,
 * then falls back to deterministic Indian/English keyword rules.
 */

export interface CategorySuggestion {
  categoryId: string;
  categoryName: string;
  reason: string;
  confidence: 'high' | 'medium';
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
}

export function suggestFinanceCategory(params: {
  description: string;
  type: CashflowKind;
  categories: ReadonlyArray<{ id: string; name: string; kind: CashflowKind }>;
  recentTransactions: ReadonlyArray<{
    description: string;
    category_id: string | null;
    type: CashflowKind;
  }>;
}): CategorySuggestion | null {
  const desc = params.description.trim();
  if (!desc) return null;

  const eligible = params.categories.filter((c) => c.kind === params.type);
  if (eligible.length === 0) return null;
  const catById = new Map(eligible.map((c) => [c.id, c]));

  // 1. Check user's own historical transactions for the same merchant/description
  const targetTokens = new Set(normalizeTokens(desc));
  if (targetTokens.size > 0) {
    const scoreByCat = new Map<string, number>();
    for (const tx of params.recentTransactions) {
      if (tx.type !== params.type || !tx.category_id || !catById.has(tx.category_id)) continue;
      const txTokens = normalizeTokens(tx.description);
      let overlap = 0;
      for (const t of txTokens) {
        if (targetTokens.has(t)) overlap += 1;
      }
      if (overlap > 0) {
        scoreByCat.set(tx.category_id, (scoreByCat.get(tx.category_id) ?? 0) + overlap);
      }
    }

    let bestId: string | null = null;
    let bestScore = 0;
    for (const [catId, score] of scoreByCat.entries()) {
      if (score > bestScore) {
        bestScore = score;
        bestId = catId;
      }
    }
    if (bestId) {
      const cat = catById.get(bestId)!;
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        reason: 'Matches your previous transactions with a similar description.',
        confidence: 'high',
      };
    }
  }

  // 2. Fallback to deterministic keyword hint
  const parsed = parseNaturalLanguageTransaction(`${desc} 100`, '2026-01-01', 'INR');
  if (parsed?.categoryHint) {
    const hint = parsed.categoryHint.toLowerCase();
    const match =
      eligible.find((c) => c.name.toLowerCase() === hint) ??
      eligible.find((c) => c.name.toLowerCase().includes(hint));
    if (match) {
      return {
        categoryId: match.id,
        categoryName: match.name,
        reason: `Keyword match for "${parsed.categoryHint}".`,
        confidence: 'medium',
      };
    }
  }

  return null;
}
