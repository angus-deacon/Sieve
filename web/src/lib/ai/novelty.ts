export type NoveltyResult = {
  novelty: number;
  topSimilarity: number;
  top3Average: number;
};

export function computeNovelty(similarities: number[]): NoveltyResult {
  const sorted = [...similarities].sort((a, b) => b - a);
  const topSimilarity = sorted[0] ?? 0;
  const top3 = sorted.slice(0, 3);
  const top3Average =
    top3.length === 0 ? 0 : top3.reduce((sum, value) => sum + value, 0) / top3.length;

  const novelty = Math.max(0, Math.min(1, 1 - (0.7 * topSimilarity + 0.3 * top3Average)));

  return {
    novelty,
    topSimilarity,
    top3Average,
  };
}