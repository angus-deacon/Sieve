import { NextResponse } from "next/server";
import { createEmbeddings, toPgVectorLiteral } from "@/lib/ai/embeddings";
import { computeNovelty } from "@/lib/ai/novelty";
import { decideRouting, RoutingAction } from "@/lib/ai/router";
import { createClient } from "@/lib/supabase/server";

type Params = {
  params: Promise<{ captureId: string }>;
};

function createTitleFromText(input: string) {
  const normalized = input.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "Untitled Note";
  }

  return normalized.slice(0, 80);
}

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
    .select("id, user_id, raw_text, status, note_id, project_id")
    .eq("id", captureId)
    .eq("user_id", user.id)
    .single();

  if (captureError || !capture) {
    return NextResponse.json({ error: "Capture not found." }, { status: 404 });
  }

  if (capture.status !== "processed") {
    return NextResponse.json(
      { error: "Capture must be processed before routing." },
      { status: 400 }
    );
  }

  const { data: chunks, error: chunkError } = await supabase
    .from("chunks")
    .select("id, text")
    .eq("capture_id", capture.id)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (chunkError || !chunks || chunks.length === 0) {
    return NextResponse.json({ error: "No chunks found for capture." }, { status: 400 });
  }

  const combinedText = chunks.map((chunk) => chunk.text).join("\n\n");
  const queryText = combinedText.slice(0, 5000);

  const [embedding] = await createEmbeddings([queryText]);
  const queryEmbedding = toPgVectorLiteral(embedding);

  const { data: matches, error: matchError } = await supabase.rpc("match_chunks", {
    query_embedding: queryEmbedding,
    match_user_id: user.id,
    match_count: 20,
  });

  if (matchError) {
    return NextResponse.json({ error: matchError.message }, { status: 500 });
  }

  const filteredMatches = (matches ?? []).filter(
    (match: { capture_id: string; similarity: number }) => match.capture_id !== capture.id
  );

  const novelty = computeNovelty(filteredMatches.map((match: { similarity: number }) => match.similarity));

  const candidateCaptureIds = Array.from(
    new Set(filteredMatches.map((match: { capture_id: string }) => match.capture_id))
  ).slice(0, 20);

  let candidateNotes: Array<{ id: string; title: string; body_markdown: string }> = [];
  let captureToNote = new Map<string, string>();

  if (candidateCaptureIds.length > 0) {
    const { data: relatedCaptures } = await supabase
      .from("captures")
      .select("id, note_id")
      .in("id", candidateCaptureIds)
      .eq("user_id", user.id)
      .not("note_id", "is", null);

    captureToNote = new Map(
      (relatedCaptures ?? []).map((item: { id: string; note_id: string | null }) => [
        item.id,
        item.note_id as string,
      ])
    );

    const noteIds = Array.from(new Set((relatedCaptures ?? []).map((item) => item.note_id))).filter(
      Boolean
    ) as string[];

    if (noteIds.length > 0) {
      const { data: notes } = await supabase
        .from("notes")
        .select("id, title, body_markdown")
        .in("id", noteIds)
        .eq("user_id", user.id);

      candidateNotes = notes ?? [];
    }
  }

  const noteSimilarity = new Map<string, number>();
  for (const match of filteredMatches as Array<{ capture_id: string; similarity: number }>) {
    const noteId = captureToNote.get(match.capture_id);
    if (!noteId) {
      continue;
    }

    const previous = noteSimilarity.get(noteId) ?? 0;
    if (match.similarity > previous) {
      noteSimilarity.set(noteId, match.similarity);
    }
  }

  const candidates = candidateNotes
    .map((note) => ({
      noteId: note.id,
      title: note.title,
      snippet: note.body_markdown.slice(0, 320),
      similarity: noteSimilarity.get(note.id) ?? 0,
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 8);

  const decision = await decideRouting({
    inputText: queryText,
    novelty: novelty.novelty,
    candidates,
  });

  let finalAction: RoutingAction = decision.action;
  let noteId: string | null = null;
  let projectId: string | null = null;
  let previousBody: string | null = null;

  if (decision.action === "append" && decision.targetNoteId) {
    const target = candidateNotes.find((note) => note.id === decision.targetNoteId);

    if (!target) {
      finalAction = "create_note";
    } else {
      previousBody = target.body_markdown; // saved for undo
      const merged = target.body_markdown
        ? `${target.body_markdown}\n\n---\n\n${combinedText}`
        : combinedText;

      const { data: updated, error: updateError } = await supabase
        .from("notes")
        .update({ body_markdown: merged })
        .eq("id", target.id)
        .eq("user_id", user.id)
        .select("id, project_id")
        .single();

      if (updateError || !updated) {
        return NextResponse.json({ error: "Failed to append to note." }, { status: 500 });
      }

      noteId = updated.id;
      projectId = updated.project_id;
    }
  }

  if (finalAction === "create_project") {
    const projectTitle = decision.title?.trim() || createTitleFromText(combinedText);
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .insert({
        user_id: user.id,
        title: projectTitle,
        summary: combinedText.slice(0, 500),
        created_by_ai: true,
      })
      .select("id")
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: "Failed to create project." }, { status: 500 });
    }

    projectId = project.id;
    // Fall through to create_note so the full capture text is saved as
    // the first note inside this new project.
    finalAction = "create_note";
  }

  if (finalAction === "create_note") {
    const noteTitle = decision.title?.trim() || createTitleFromText(combinedText);
    const { data: note, error: noteError } = await supabase
      .from("notes")
      .insert({
        user_id: user.id,
        project_id: projectId,
        title: noteTitle,
        body_markdown: combinedText,
        created_by_ai: true,
      })
      .select("id, project_id")
      .single();

    if (noteError || !note) {
      return NextResponse.json({ error: "Failed to create note." }, { status: 500 });
    }

    noteId = note.id;
    projectId = note.project_id;
  }

  if (finalAction === "append" && !noteId) {
    const noteTitle = createTitleFromText(combinedText);
    const { data: note, error: noteError } = await supabase
      .from("notes")
      .insert({
        user_id: user.id,
        title: noteTitle,
        body_markdown: combinedText,
        created_by_ai: true,
      })
      .select("id, project_id")
      .single();

    if (noteError || !note) {
      return NextResponse.json({ error: "Failed to create fallback note." }, { status: 500 });
    }

    finalAction = "create_note";
    noteId = note.id;
    projectId = note.project_id;
  }

  await supabase
    .from("captures")
    .update({ note_id: noteId, project_id: projectId })
    .eq("id", capture.id)
    .eq("user_id", user.id);

  // Auto-assign AI-suggested categories to the note
  const appliedCategories: string[] = [];
  if (noteId && decision.categorySuggestions.length > 0) {
    const names = decision.categorySuggestions
      .map((s) => s.trim().slice(0, 60))
      .filter(Boolean);

    const catIds = await Promise.all(
      names.map(async (name) => {
        const { data: existing } = await supabase
          .from("categories")
          .select("id")
          .eq("user_id", user.id)
          .ilike("name", name)
          .limit(1);

        if (existing?.[0]?.id) return { name, id: existing[0].id };

        const { data: created } = await supabase
          .from("categories")
          .insert({ user_id: user.id, name })
          .select("id")
          .single();
        return created?.id ? { name, id: created.id } : null;
      })
    );

    const valid = catIds.filter((c): c is { name: string; id: string } => c !== null);

    await Promise.all(
      valid.map(({ id: catId }) =>
        supabase
          .from("note_categories")
          .upsert({ note_id: noteId, category_id: catId }, { onConflict: "note_id,category_id" })
      )
    );

    appliedCategories.push(...valid.map((c) => c.name));
  }

  await supabase.from("ai_actions").insert({
    user_id: user.id,
    capture_id: capture.id,
    action_type: finalAction,
    target_id: noteId ?? projectId,
    confidence: decision.confidence,
    rationale: decision.rationale,
    evidence_json: {
      novelty,
      candidates,
      categorySuggestions: decision.categorySuggestions,
      ...(previousBody !== null ? { previousBody } : {}),
    },
  });

  return NextResponse.json({
    captureId: capture.id,
    action: finalAction,
    noteId,
    projectId,
    novelty,
    confidence: decision.confidence,
    rationale: decision.rationale,
    categories: appliedCategories,
  });
}