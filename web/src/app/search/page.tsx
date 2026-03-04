import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createEmbeddings, toPgVectorLiteral } from "@/lib/ai/embeddings";

type Props = {
  searchParams: Promise<{ q?: string }>;
};

type NoteResult = {
  id: string;
  title: string;
  body_markdown: string;
  updated_at: string;
  similarity: number;
  project: { id: string; title: string } | null;
};

async function searchNotes(query: string, userId: string): Promise<NoteResult[]> {
  const supabase = await createClient();

  const [embedding] = await createEmbeddings([query.slice(0, 5000)]);
  const queryEmbedding = toPgVectorLiteral(embedding);

  const { data: matches, error } = await supabase.rpc("match_chunks", {
    query_embedding: queryEmbedding,
    match_user_id: userId,
    match_count: 30,
  });

  if (error || !matches || matches.length === 0) return [];

  // Resolve capture_id → note_id, keeping best similarity per note
  const captureSimilarity = new Map<string, number>();
  for (const m of matches as Array<{ capture_id: string; similarity: number }>) {
    const prev = captureSimilarity.get(m.capture_id) ?? 0;
    if (m.similarity > prev) captureSimilarity.set(m.capture_id, m.similarity);
  }

  const captureIds = Array.from(captureSimilarity.keys());
  const { data: captures } = await supabase
    .from("captures")
    .select("id, note_id")
    .in("id", captureIds)
    .eq("user_id", userId)
    .not("note_id", "is", null);

  if (!captures || captures.length === 0) return [];

  const noteSimilarity = new Map<string, number>();
  for (const c of captures as Array<{ id: string; note_id: string }>) {
    const sim = captureSimilarity.get(c.id) ?? 0;
    const prev = noteSimilarity.get(c.note_id) ?? 0;
    if (sim > prev) noteSimilarity.set(c.note_id, sim);
  }

  const noteIds = Array.from(noteSimilarity.keys());
  const { data: notes } = await supabase
    .from("notes")
    .select("id, title, body_markdown, updated_at, projects(id, title)")
    .in("id", noteIds)
    .eq("user_id", userId);

  if (!notes) return [];

  return notes
    .map((note) => ({
      id: note.id,
      title: note.title,
      body_markdown: note.body_markdown,
      updated_at: note.updated_at,
      similarity: noteSimilarity.get(note.id) ?? 0,
      project: note.projects as unknown as { id: string; title: string } | null,
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 12);
}

export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const results: NoteResult[] = query ? await searchNotes(query, user.id) : [];

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Search</h1>
      <p className="mt-1 text-sm text-zinc-500">Find notes by meaning, not just keywords.</p>

      <form method="GET" action="/search" className="mt-6 flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={query}
          autoFocus={!query}
          placeholder="Describe what you're looking for…"
          className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
        />
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Search
        </button>
      </form>

      {query && (
        <div className="mt-8">
          {results.length === 0 ? (
            <p className="text-sm text-zinc-500">
              No notes found for <span className="font-medium text-zinc-700">&ldquo;{query}&rdquo;</span>.
              Try rephrasing or{" "}
              <Link href="/notes/new" className="underline hover:text-zinc-900">
                create a new note
              </Link>
              .
            </p>
          ) : (
            <>
              <p className="text-xs text-zinc-400 mb-4">
                {results.length} result{results.length !== 1 ? "s" : ""} for{" "}
                <span className="font-medium text-zinc-600">&ldquo;{query}&rdquo;</span>
              </p>
              <ul className="space-y-3">
                {results.map((note) => {
                  const pct = Math.round(note.similarity * 100);
                  const preview = note.body_markdown.slice(0, 200).trim();
                  return (
                    <li key={note.id} className="rounded-lg border border-zinc-200 p-4 hover:border-zinc-300 transition-colors">
                      <div className="flex items-start justify-between gap-4">
                        <Link
                          href={`/notes/${note.id}`}
                          className="text-sm font-medium text-zinc-900 hover:underline leading-snug"
                        >
                          {note.title}
                        </Link>
                        <span className="text-xs text-zinc-400 flex-shrink-0">{pct}% match</span>
                      </div>

                      {preview && (
                        <p className="mt-1.5 text-xs text-zinc-500 leading-relaxed line-clamp-2">
                          {preview}
                          {note.body_markdown.length > 200 ? "…" : ""}
                        </p>
                      )}

                      <div className="mt-2 flex items-center gap-3 text-xs text-zinc-400">
                        <span>{new Date(note.updated_at).toLocaleDateString()}</span>
                        {note.project && (
                          <Link
                            href={`/projects/${note.project.id}`}
                            className="hover:text-zinc-700 underline"
                          >
                            {note.project.title}
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </main>
  );
}
