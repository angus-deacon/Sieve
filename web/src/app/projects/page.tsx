import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, title, summary, created_by_ai, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <Link
          href="/projects/new"
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700"
        >
          + New project
        </Link>
      </div>
      <p className="mt-1 text-sm text-zinc-500">
        Sieve creates projects automatically when notes cluster around a theme.
      </p>

      {!projects || projects.length === 0 ? (
        <p className="mt-6 text-zinc-500">
          No projects yet.{" "}
          <Link href="/" className="underline">
            Capture a few notes
          </Link>{" "}
          and Sieve will group them.
        </p>
      ) : (
        <ul className="mt-6 space-y-2">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="flex items-start justify-between gap-4 rounded-lg border border-zinc-200 p-4 hover:border-zinc-400 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-zinc-900 truncate">{project.title}</p>
                  {project.summary && (
                    <p className="mt-1 text-sm text-zinc-500 truncate">
                      {project.summary.slice(0, 140)}
                    </p>
                  )}
                </div>
                <div className="flex-shrink-0 text-right space-y-1">
                  {project.created_by_ai && (
                    <span className="block text-xs rounded-full bg-blue-50 text-blue-600 px-2 py-0.5">
                      AI
                    </span>
                  )}
                  <p className="text-xs text-zinc-400">
                    {new Date(project.created_at).toLocaleDateString()}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
