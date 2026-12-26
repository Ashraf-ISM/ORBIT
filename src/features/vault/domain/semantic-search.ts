/**
 * Pure zero-dependency TF-IDF + cosine similarity + synonym-expanded
 * Semantic Knowledge Ranker (Master Spec §5 Vault Semantic Search).
 * Operates strictly on server-authorized user items (respecting RLS & Journal opt-in).
 */

export interface SemanticCorpusItem {
  id: string;
  kind: 'note' | 'document' | 'project' | 'journal';
  title: string;
  body: string;
  tags?: string[];
  href: string;
  updatedAt?: string;
}

export interface SemanticSearchHit {
  id: string;
  kind: SemanticCorpusItem['kind'];
  title: string;
  href: string;
  score: number;
  snippet: string;
  matchedTerms: string[];
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'my', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was',
  'were', 'will', 'with', 'about', 'into', 'over', 'your', 'our', 'their',
]);

const SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  ['spend', 'expense', 'cost', 'bill', 'payment', 'purchase', 'money', 'budget'],
  ['salary', 'income', 'earning', 'paycheck', 'freelance', 'revenue', 'invoice'],
  ['loan', 'emi', 'debt', 'mortgage', 'credit', 'interest'],
  ['save', 'saving', 'savings', 'fund', 'emergency', 'deposit'],
  ['study', 'learn', 'learning', 'course', 'exam', 'revision', 'notes', 'syllabus'],
  ['career', 'job', 'interview', 'resume', 'cv', 'portfolio', 'certification', 'skill'],
  ['health', 'workout', 'gym', 'exercise', 'sleep', 'run', 'fitness', 'habit'],
  ['rent', 'house', 'housing', 'flat', 'apartment', 'utility', 'electricity'],
  ['tax', 'gst', 'itr', 'filing', 'receipt', 'deduction'],
  ['plan', 'schedule', 'deadline', 'milestone', 'roadmap', 'goal', 'sprint'],
];

const SYNONYM_MAP = new Map<string, string[]>();
for (const cluster of SYNONYM_CLUSTERS) {
  for (const term of cluster) {
    SYNONYM_MAP.set(
      term,
      cluster.filter((t) => t !== term),
    );
  }
}

export function stemToken(raw: string): string {
  const token = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (token.length <= 3) return token;
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith('ing') && token.length > 5) return token.slice(0, -3);
  if (token.endsWith('ed') && token.length > 4) return token.slice(0, -2);
  if (token.endsWith('es') && token.length > 4) return token.slice(0, -2);
  if (token.endsWith('s') && !token.endsWith('ss') && token.length > 4) return token.slice(0, -1);
  return token;
}

export function tokenizeSemanticText(text: string): string[] {
  const rawTokens = text.toLowerCase().split(/[^a-z0-9]+/g);
  const out: string[] = [];
  for (const raw of rawTokens) {
    if (!raw || raw.length < 2 || STOP_WORDS.has(raw)) continue;
    const stemmed = stemToken(raw);
    if (stemmed.length >= 2 && !STOP_WORDS.has(stemmed)) {
      out.push(stemmed);
    }
  }
  return out;
}

function expandQueryWeights(queryTokens: readonly string[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const t of queryTokens) {
    weights.set(t, (weights.get(t) ?? 0) + 1.0);
    const syns = SYNONYM_MAP.get(t);
    if (syns) {
      for (const syn of syns) {
        const s = stemToken(syn);
        if (!weights.has(s)) {
          weights.set(s, 0.45);
        }
      }
    }
  }
  return weights;
}

function buildSnippet(body: string, matchedTerms: readonly string[]): string {
  const clean = body.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= 160) return clean;

  const lower = clean.toLowerCase();
  let bestIdx = -1;
  for (const term of matchedTerms) {
    const idx = lower.indexOf(term);
    if (idx >= 0 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
    }
  }

  if (bestIdx === -1) return `${clean.slice(0, 157)}…`;
  const start = Math.max(0, bestIdx - 48);
  const slice = clean.slice(start, start + 160).trim();
  return `${start > 0 ? '…' : ''}${slice}${start + 160 < clean.length ? '…' : ''}`;
}

export function rankSemanticItems(
  query: string,
  corpus: readonly SemanticCorpusItem[],
  limit = 12,
): SemanticSearchHit[] {
  const queryTokens = tokenizeSemanticText(query);
  if (queryTokens.length === 0 || corpus.length === 0) return [];

  const queryWeights = expandQueryWeights(queryTokens);
  const docCount = corpus.length;

  // Document frequency for IDF calculation
  const df = new Map<string, number>();
  const tokenizedDocs = corpus.map((item) => {
    const titleTokens = tokenizeSemanticText(item.title);
    const tagTokens = tokenizeSemanticText((item.tags ?? []).join(' '));
    const bodyTokens = tokenizeSemanticText(item.body);

    const tf = new Map<string, number>();
    for (const t of titleTokens) tf.set(t, (tf.get(t) ?? 0) + 2.4);
    for (const t of tagTokens) tf.set(t, (tf.get(t) ?? 0) + 1.8);
    for (const t of bodyTokens) tf.set(t, (tf.get(t) ?? 0) + 1.0);

    for (const key of tf.keys()) {
      df.set(key, (df.get(key) ?? 0) + 1);
    }

    return { item, tf };
  });

  // Compute query vector norm
  let queryNormSq = 0;
  const queryIdfVec = new Map<string, number>();
  for (const [term, qWeight] of queryWeights.entries()) {
    const docFreq = df.get(term) ?? 0;
    const idf = Math.log((docCount + 1) / (docFreq + 1)) + 1;
    const val = qWeight * idf;
    queryIdfVec.set(term, val);
    queryNormSq += val * val;
  }
  const queryNorm = Math.sqrt(queryNormSq);
  if (queryNorm === 0) return [];

  const hits: SemanticSearchHit[] = [];

  for (const { item, tf } of tokenizedDocs) {
    let dot = 0;
    let docNormSq = 0;
    const matchedTerms: string[] = [];

    for (const [term, freq] of tf.entries()) {
      const idf = Math.log((docCount + 1) / ((df.get(term) ?? 0) + 1)) + 1;
      const weight = (1 + Math.log(freq)) * idf;
      docNormSq += weight * weight;

      const qVal = queryIdfVec.get(term);
      if (qVal !== undefined) {
        dot += weight * qVal;
        matchedTerms.push(term);
      }
    }

    if (dot <= 0 || docNormSq <= 0) continue;
    const cosine = dot / (Math.sqrt(docNormSq) * queryNorm);
    const rounded = Math.round(cosine * 1000) / 1000;
    if (rounded < 0.05) continue;

    hits.push({
      id: item.id,
      kind: item.kind,
      title: item.title,
      href: item.href,
      score: rounded,
      snippet: buildSnippet(item.body || item.title, matchedTerms),
      matchedTerms: matchedTerms.slice(0, 6),
    });
  }

  hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  return hits.slice(0, Math.max(1, limit));
}
