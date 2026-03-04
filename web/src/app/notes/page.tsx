import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function NotesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: notes } = await supabase
    .from("notes")
    .select("id, title, body_markdown, created_by_ai, updated_at, projects(id, title)")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Notes</h1>
        <Link
          href="/notes/new"
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
        >
          + New note
        </Link>
      </div>

      {!notes || notes.length === 0 ? (
        <p className="mt-6 text-zinc-500">
          No notes yet.{" "}
          <Link href="/" className="underline">
            Capture something
          </Link>{" "}
          to get started.
        </p>
      ) : (
        <ul className="mt-6 space-y-2">
          {notes.map((note) => {
            const project = note.projects as unknown as { id: string; title: string } | null;
            return (
              <li key={note.id}>
                <Link
                  href={`/notes/${note.id}`}
                  className="flex items-start justify-between gap-4 rounded-lg border border-zinc-200 p-4 hover:border-zinc-400 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-zinc-900 truncate">{note.title}</p>
                    <p className="mt-1 text-sm text-zinc-500 truncate">
                      {note.body_markdown.slice(0, 140)}
                    </p>
                    {project && (
                      <p className="mt-1.5 text-xs text-zinc-400">
                        {project.title}
                      </p>
                    )}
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
            );
          })}
        </ul>
      )}
    </main>
  );
}
