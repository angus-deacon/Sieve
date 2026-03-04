type ChunkOptions = {
  maxChunkChars?: number;
  overlapChars?: number;
};

export type TextChunk = {
  text: string;
  tokenCount: number;
};

function estimateTokens(text: string) {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function splitIntoChunks(input: string, options?: ChunkOptions): TextChunk[] {
  const maxChunkChars = options?.maxChunkChars ?? 1200;
  const overlapChars = options?.overlapChars ?? 160;
  const text = input.trim();

  if (!text) {
    return [];
  }

  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < text.length) {
    const idealEnd = Math.min(start + maxChunkChars, text.length);
    let end = idealEnd;

    if (idealEnd < text.length) {
      const boundary = text.lastIndexOf("\n", idealEnd);
      if (boundary > start + 200) {
        end = boundary;
      }
    }

    const chunkText = text.slice(start, end).trim();
    if (chunkText) {
      chunks.push({
        text: chunkText,
        tokenCount: estimateTokens(chunkText),
      });
    }

    if (end >= text.length) {
      break;
    }

    start = Math.max(end - overlapChars, start + 1);
  }

  return chunks;
}