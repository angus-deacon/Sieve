import { redirect } from "next/navigation";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export default async function NewProjectPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  async function createProject(formData: FormData) {
    "use server";
    const title = String(formData.get("title") ?? "").trim();
    const summary = String(formData.get("summary") ?? "").trim();

    if (!title) redirect("/projects/new?error=Title+is+required.");

    const db = await createClient();
    const {
      data: { user: currentUser },
    } = await db.auth.getUser();
    if (!currentUser) redirect("/login");

    const { data: project, error } = await db
      .from("projects")
      .insert({
        user_id: currentUser.id,
        title,
        summary: summary || null,
        created_by_ai: false,
      })
      .select("id")
      .single();

    if (error || !project) {
      redirect(
        `/projects/new?error=${encodeURIComponent(error?.message ?? "Failed to create project.")}`
      );
    }

    revalidatePath("/projects");
    redirect(`/projects/${project.id}`);
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center gap-2 text-sm text-zinc-400 mb-8">
        <Link href="/projects" className="hover:text-zinc-700">
          Projects
        </Link>
        <span>/</span>
        <span className="text-zinc-600">New</span>
      </div>

      <h1 className="text-2xl font-semibold">New project</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Group related notes together. Sieve can also create projects automatically.
      </p>

      <form action={createProject} className="mt-8 space-y-5">
        <div>
          <label htmlFor="title" className="block text-sm font-medium mb-1">
            Name
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            autoFocus
            placeholder="e.g. Product research, Q2 planning"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </div>

        <div>
          <label htmlFor="summary" className="block text-sm font-medium mb-1">
            Description{" "}
            <span className="font-normal text-zinc-400">(optional)</span>
          </label>
          <textarea
            id="summary"
            name="summary"
            rows={4}
            placeholder="What is this project about?"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-400"
          />
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Create project
          </button>
          <Link
            href="/projects"
            className="rounded-md border border-zinc-200 px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
