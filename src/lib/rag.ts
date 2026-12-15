import { FarmMemory } from "../types/farm";

export interface RetrievedMemory {
  question: string;
  answerSummary: string;
  topic: string;
  dateLabel: string;
  score: number;
}

export async function fetchTextEmbedding(text: string, timeoutMs = 2200): Promise<number[] | null> {
  const cleaned = text.trim().slice(0, 2000);
  if (!cleaned) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch("/api/embed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleaned }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { embedding?: unknown };
    if (!Array.isArray(data.embedding) || data.embedding.length === 0) return null;
    return data.embedding
      .slice(0, 256)
      .map((val) => (typeof val === "number" && Number.isFinite(val) ? val : 0));
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function tokenizeBilingual(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .split(/\s+/)
      .filter((token) => token.length >= 2),
  );
}

function lexicalOverlapScore(queryTokens: Set<string>, docText: string): number {
  if (queryTokens.size === 0) return 0;
  const docTokens = tokenizeBilingual(docText);
  if (docTokens.size === 0) return 0;
  let hits = 0;
  queryTokens.forEach((tok) => {
    if (docTokens.has(tok)) hits += 1;
  });
  return hits / Math.sqrt(queryTokens.size * docTokens.size);
}

/**
 * Retrieves the top-K most relevant past farmer Q&A memories using
 * Gemini semantic embeddings (cosine similarity) + bilingual lexical overlap.
 */
export async function retrieveRelevantMemories(
  queryText: string,
  memories: FarmMemory[],
  topK = 3,
): Promise<{
  selected: RetrievedMemory[];
  queryEmbedding: number[] | null;
}> {
  if (memories.length === 0) {
    return { selected: [], queryEmbedding: null };
  }

  const queryEmbedding = await fetchTextEmbedding(queryText);
  const queryTokens = tokenizeBilingual(queryText);

  const scored = memories.map((mem) => {
    const lex = lexicalOverlapScore(
      queryTokens,
      `${mem.topic} ${mem.question} ${mem.answerSummary}`,
    );
    const sem =
      queryEmbedding && mem.embedding.length > 0
        ? cosineSimilarity(queryEmbedding, mem.embedding)
        : 0;

    // Combine semantic similarity with lexical match; fallback cleanly to lexical if embedding unavailable
    const score = queryEmbedding ? 0.8 * sem + 0.2 * lex : lex;

    return {
      question: mem.question,
      answerSummary: mem.answerSummary,
      topic: mem.topic,
      dateLabel: mem.dateLabel,
      score,
    };
  });

  const minThreshold = queryEmbedding ? 0.36 : 0.08;
  const ranked = scored
    .filter((item) => item.score >= minThreshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  // If the farmer has memories and nothing hit the strict semantic threshold, include the 1 most recent memory for basic continuity
  if (ranked.length === 0 && memories.length > 0) {
    const latest = memories[0];
    return {
      selected: [
        {
          question: latest.question,
          answerSummary: latest.answerSummary,
          topic: latest.topic,
          dateLabel: latest.dateLabel,
          score: 0.3,
        },
      ],
      queryEmbedding,
    };
  }

  return { selected: ranked, queryEmbedding };
}
