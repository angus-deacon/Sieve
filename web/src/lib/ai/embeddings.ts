import OpenAI from "openai";

const DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";

export function getClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing.");
  }

  return new OpenAI({ apiKey });
}

export async function createEmbeddings(inputs: string[]) {
  if (inputs.length === 0) {
    return [] as number[][];
  }

  const client = getClient();
  const model = process.env.OPENAI_EMBEDDING_MODEL ?? DEFAULT_EMBEDDING_MODEL;

  const response = await client.embeddings.create({
    model,
    input: inputs,
  });

  return response.data.map((item) => item.embedding);
}

export function toPgVectorLiteral(embedding: number[]) {
  return `[${embedding.join(",")}]`;
}