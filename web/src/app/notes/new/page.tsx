import { redirect } from "next/navigation";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export default async function NewNotePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, title")
    .eq("user_id", user.id)
    .order("title", { ascending: true });

  async function createNote(formData: FormData) {
    "use server";
    const title = String(formData.get("title") ?? "").trim();
    const body = String(formData.get("body") ?? "").trim();
    const projectId = String(formData.get("project_id") ?? "").trim() || null;

    if (!title) redirect("/notes/new?error=Title+is+required.");

    const db = await createClient();
    const {
      data: { user: currentUser },
    } = await db.auth.getUser();
    if (!currentUser) redirect("/login");

    const { data: note, error } = await db
      .from("notes")
      .insert({
        user_id: currentUser.id,
        title,
        body_markdown: body,
        project_id: projectId,
        created_by_ai: false,
      })
      .select("id")
      .single();

    if (error || !note) {
      redirect(`/notes/new?error=${encodeURIComponent(error?.message ?? "Failed to create note.")}`);
    }

    revalidatePath("/notes");
    redirect(`/notes/${note.id}`);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center gap-2 text-sm text-zinc-400 mb-8">
        <Link href="/notes" className="hover:text-zinc-700">
          Notes
        </Link>
        <span>/</span>
        <span className="text-zinc-600">New</span>
      </div>

      <h1 className="text-2xl font-semibold">New note</h1>

      <form action={createNote} className="mt-8 space-y-5">
        <div>
          <label htmlFor="title" className="block text-sm font-medium mb-1">
            Title
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            autoFocus
            placeholder="Give this note a name"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </div>

        <div>
          <label htmlFor="body" className="block text-sm font-medium mb-1">
            Content
          </label>
          <textarea
            id="body"
            name="body"
            rows={14}
            placeholder="Write anything — Sieve will handle categorization."
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </div>

        <div>
          <label htmlFor="project_id" className="block text-sm font-medium mb-1">
            Project{" "}
            <span className="font-normal text-zinc-400">(optional)</span>
          </label>
          <select
            id="project_id"
            name="project_id"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          >
            <option value="">— No project —</option>
            {projects?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Create note
          </button>
          <Link
            href="/notes"
            className="rounded-md border border-zinc-200 px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
