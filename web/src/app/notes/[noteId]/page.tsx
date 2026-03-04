import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import CategoryManager from "@/components/category-manager";
import UndoButton from "@/components/undo-button";

type Props = {
  params: Promise<{ noteId: string }>;
};

export default async function NoteDetailPage({ params }: Props) {
  const { noteId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [
    { data: note },
    { data: noteCategories },
    { data: allCategories },
    { data: lastAppendActions },
  ] = await Promise.all([
    supabase
      .from("notes")
      .select("id, title, body_markdown, created_by_ai, created_at, updated_at, projects(id, title)")
      .eq("id", noteId)
      .eq("user_id", user.id)
      .single(),
    supabase
      .from("note_categories")
      .select("category_id, categories(id, name)")
      .eq("note_id", noteId),
    supabase
      .from("categories")
      .select("id, name")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("ai_actions")
      .select("id, evidence_json")
      .eq("target_id", noteId)
      .eq("action_type", "append")
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  if (!note) notFound();

  const project = note.projects as unknown as { id: string; title: string } | null;

  const appliedCategories = (noteCategories ?? []).flatMap((nc) => {
    const cat = nc.categories as unknown as { id: string; name: string } | null;
    return cat ? [cat] : [];
  });

  const previousBody =
    (lastAppendActions?.[0]?.evidence_json as { previousBody?: string } | null)?.previousBody ??
    null;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center gap-2 text-sm text-zinc-400 mb-8">
        <Link href="/notes" className="hover:text-zinc-700">
          Notes
        </Link>
        <span>/</span>
        <span className="text-zinc-600 truncate max-w-xs">{note.title}</span>
      </div>

      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold leading-snug">{note.title}</h1>
        <div className="flex items-center gap-2 flex-shrink-0">
          {note.created_by_ai && (
            <span className="text-xs rounded-full bg-blue-50 text-blue-600 px-2.5 py-1">AI</span>
          )}
          <Link
            href={`/notes/${note.id}/edit`}
            className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50"
          >
            Edit
          </Link>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
        <span>Updated {new Date(note.updated_at).toLocaleString()}</span>
        {project && (
          <Link href={`/projects/${project.id}`} className="hover:text-zinc-700 underline">
            {project.title}
          </Link>
        )}
        {previousBody !== null && (
          <UndoButton noteId={noteId} previousBody={previousBody} />
        )}
      </div>

      <div className="mt-4">
        <CategoryManager
          noteId={noteId}
          applied={appliedCategories}
          all={allCategories ?? []}
        />
      </div>

      <div className="mt-8 border-t border-zinc-100 pt-8">
        <pre className="whitespace-pre-wrap font-sans text-sm text-zinc-800 leading-relaxed">
          {note.body_markdown}
        </pre>
      </div>
    </main>
  );
}
