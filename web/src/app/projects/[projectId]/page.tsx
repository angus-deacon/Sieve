import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type Props = {
  params: Promise<{ projectId: string }>;
};

export default async function ProjectDetailPage({ params }: Props) {
  const { projectId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: project } = await supabase
    .from("projects")
    .select("id, title, summary, created_by_ai, created_at")
    .eq("id", projectId)
    .eq("user_id", user.id)
    .single();

  if (!project) notFound();

  const { data: notes } = await supabase
    .from("notes")
    .select("id, title, body_markdown, created_by_ai, updated_at")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-center gap-2 text-sm text-zinc-400 mb-8">
        <Link href="/projects" className="hover:text-zinc-700">
          Projects
        </Link>
        <span>/</span>
        <span className="text-zinc-600 truncate max-w-xs">{project.title}</span>
      </div>

      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold leading-snug">{project.title}</h1>
        {project.created_by_ai && (
          <span className="flex-shrink-0 text-xs rounded-full bg-blue-50 text-blue-600 px-2.5 py-1">
            Created by AI
          </span>
        )}
      </div>

      <p className="mt-1 text-xs text-zinc-400">
        Created {new Date(project.created_at).toLocaleDateString()}
      </p>

      {project.summary && (
        <p className="mt-4 text-sm text-zinc-600 leading-relaxed">{project.summary}</p>
      )}

      <div className="mt-10">
        <h2 className="text-sm font-semibold text-zinc-500 uppercase tracking-wide">
          Notes ({notes?.length ?? 0})
        </h2>

        {!notes || notes.length === 0 ? (
          <p className="mt-4 text-zinc-500 text-sm">No notes in this project yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {notes.map((note) => (
              <li key={note.id}>
                <Link
                  href={`/notes/${note.id}`}
                  className="flex items-start justify-between gap-4 rounded-lg border border-zinc-200 p-4 hover:border-zinc-400 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-zinc-900 truncate">{note.title}</p>
                    <p className="mt-1 text-sm text-zinc-500 truncate">
                      {note.body_markdown.slice(0, 120)}
                    </p>
                  </div>
                  <div className="flex-shrink-0 text-right space-y-1">
                    {note.created_by_ai && (
                      <span className="block text-xs rounded-full bg-blue-50 text-blue-600 px-2 py-0.5">
                        AI
                      </span>
                    )}
                    <p className="text-xs text-zinc-400">
                      {new Date(note.updated_at).toLocaleDateString()}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
