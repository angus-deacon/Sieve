import { NextResponse } from "next/server";
import { createEmbeddings, toPgVectorLiteral } from "@/lib/ai/embeddings";
import { createClient } from "@/lib/supabase/server";

type RelatedRequest = {
  text?: string;
  limit?: number;
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as RelatedRequest;
  const text = String(body.text ?? "").trim();
  const limit = Math.max(1, Math.min(25, body.limit ?? 8));

  if (!text) {
    return NextResponse.json({ error: "Query text is required." }, { status: 400 });
  }

  const [embedding] = await createEmbeddings([text]);
  const queryEmbedding = toPgVectorLiteral(embedding);

  const { data, error } = await supabase.rpc("match_chunks", {
    query_embedding: queryEmbedding,
    match_user_id: user.id,
    match_count: limit,
  });

  if (error) {
    return NextResponse.json(
      { error: "Similarity retrieval failed.", details: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ matches: data ?? [] });
}