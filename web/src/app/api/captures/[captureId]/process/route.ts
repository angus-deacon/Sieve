import { NextResponse } from "next/server";
import { splitIntoChunks } from "@/lib/ai/chunking";
import { createEmbeddings, toPgVectorLiteral } from "@/lib/ai/embeddings";
import { extractCaptureText } from "@/lib/ingestion/extract-content";
import { createClient } from "@/lib/supabase/server";

type Params = {
  params: Promise<{ captureId: string }>;
};

export async function POST(_request: Request, { params }: Params) {
  const { captureId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: capture, error: captureError } = await supabase
    .from("captures")
    .select("id, user_id, raw_text, file_url, status")
    .eq("id", captureId)
    .eq("user_id", user.id)
    .single();

  if (captureError || !capture) {
    return NextResponse.json({ error: "Capture not found." }, { status: 404 });
  }

  await supabase
    .from("captures")
    .update({ status: "processing", error_message: null })
    .eq("id", capture.id)
    .eq("user_id", user.id);

  try {
    const text = await extractCaptureText(supabase, capture.raw_text, capture.file_url);
    const chunks = splitIntoChunks(text);

    if (chunks.length === 0) {
      throw new Error("No processable text content found for this capture.");
    }

    const embeddings = await createEmbeddings(chunks.map((chunk) => chunk.text));

    if (embeddings.length !== chunks.length) {
      throw new Error("Embedding response size did not match chunk count.");
    }

    await supabase.from("chunks").delete().eq("capture_id", capture.id).eq("user_id", user.id);

    const rows = chunks.map((chunk, index) => ({
      user_id: user.id,
      capture_id: capture.id,
      text: chunk.text,
      token_count: chunk.tokenCount,
      embedding: toPgVectorLiteral(embeddings[index]),
    }));

    const { error: insertError } = await supabase.from("chunks").insert(rows);

    if (insertError) {
      throw new Error(insertError.message);
    }

    await supabase
      .from("captures")
      .update({ status: "processed", processed_at: new Date().toISOString(), error_message: null })
      .eq("id", capture.id)
      .eq("user_id", user.id);

    return NextResponse.json({
      captureId: capture.id,
      status: "processed",
      chunkCount: rows.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Capture processing failed.";

    await supabase
      .from("captures")
      .update({ status: "failed", error_message: message })
      .eq("id", capture.id)
      .eq("user_id", user.id);

    return NextResponse.json({ error: message }, { status: 400 });
  }
}