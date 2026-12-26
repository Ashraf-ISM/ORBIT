/**
 * Pure document text chunking and keyword/TF passage ranking for Vault Document AI
 * (VLT-09, docs/architecture/10-ai-architecture.md §8).
 */

export const MAX_EXTRACTED_TEXT_CHARS = 500_000;

export interface DocumentChunk {
  index: number;
  text: string;
}

export interface RankedPassage {
  chunkIndex: number;
  excerpt: string;
  score: number;
}

export function normalizeExtractedText(raw: string): string {
  const cleaned = raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned.length > MAX_EXTRACTED_TEXT_CHARS
    ? cleaned.slice(0, MAX_EXTRACTED_TEXT_CHARS)
    : cleaned;
}

export function chunkDocumentText(
  text: string,
  maxChars = 16000,
  overlapChars = 400,
): DocumentChunk[] {
  const normalized = normalizeExtractedText(text);
  if (!normalized) return [];
  if (normalized.length <= maxChars) {
    return [{ index: 0, text: normalized }];
  }

  const chunks: DocumentChunk[] = [];
  let start = 0;
  let index = 0;
  const safeStep = Math.max(1000, maxChars - overlapChars);

  while (start < normalized.length && index < 60) {
    let end = Math.min(start + maxChars, normalized.length);
    if (end < normalized.length) {
      const breakPos = normalized.lastIndexOf('\n', end);
      if (breakPos > start + maxChars * 0.6) {
        end = breakPos;
      }
    }
    const slice = normalized.slice(start, end).trim();
    if (slice) {
      chunks.push({ index, text: slice });
      index += 1;
    }
    if (end >= normalized.length) break;
    start = Math.max(end - overlapChars, start + safeStep);
  }

  return chunks;
}

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'are',
  'was',
  'were',
  'have',
  'has',
  'had',
  'what',
  'when',
  'where',
  'which',
  'who',
  'how',
  'why',
  'about',
  'does',
  'into',
  'your',
  'can',
  'will',
  'not',
]);

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/**
 * Selects the most relevant passages from a document for a user question so
 * Document Q&A stays within tight token budgets and returns cited excerpts.
 */
export function selectRelevantPassages(
  text: string,
  question: string,
  topK = 4,
): RankedPassage[] {
  const normalized = normalizeExtractedText(text);
  if (!normalized) return [];

  const chunks = chunkDocumentText(normalized, 1800, 200);
  const queryTerms = Array.from(new Set(tokenize(question)));

  if (queryTerms.length === 0) {
    return chunks.slice(0, topK).map((c) => ({
      chunkIndex: c.index,
      excerpt: c.text.slice(0, 1200),
      score: 1,
    }));
  }

  const scored: RankedPassage[] = chunks.map((chunk) => {
    const lower = chunk.text.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      let idx = 0;
      let hits = 0;
      while ((idx = lower.indexOf(term, idx)) !== -1 && hits < 8) {
        hits += 1;
        idx += term.length;
      }
      if (hits > 0) {
        score += 1 + Math.log2(hits);
      }
    }
    return {
      chunkIndex: chunk.index,
      excerpt: chunk.text.slice(0, 1200),
      score: Number(score.toFixed(3)),
    };
  });

  scored.sort((a, b) => b.score - a.score || a.chunkIndex - b.chunkIndex);
  const top = scored.filter((s) => s.score > 0).slice(0, topK);
  return top.length > 0 ? top : scored.slice(0, Math.min(2, scored.length));
}
