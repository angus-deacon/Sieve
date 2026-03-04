import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  searchParams: Promise<{ error?: string; success?: string }>;
};

export default async function CategoriesPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, description, created_at")
    .eq("user_id", user.id)
    .order("name", { ascending: true });

  async function createCategory(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();

    if (!name) {
      redirect("/categories?error=Name+is+required.");
    }

    const db = await createClient();
    const {
      data: { user: currentUser },
    } = await db.auth.getUser();

    if (!currentUser) redirect("/login");

    const { error } = await db
      .from("categories")
      .insert({ user_id: currentUser.id, name, description: description || null });

    if (error) {
      redirect(`/categories?error=${encodeURIComponent(error.message)}`);
    }

    revalidatePath("/categories");
    redirect("/categories?success=Category+created.");
  }

  async function deleteCategory(formData: FormData) {
    "use server";
    const categoryId = String(formData.get("categoryId") ?? "").trim();
    if (!categoryId) return;

    const db = await createClient();
    const {
      data: { user: currentUser },
    } = await db.auth.getUser();

    if (!currentUser) redirect("/login");

    await db
      .from("categories")
      .delete()
      .eq("id", categoryId)
      .eq("user_id", currentUser.id);

    revalidatePath("/categories");
    redirect("/categories");
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Categories</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Labels that Sieve assigns to notes. Create your own or let AI suggest them.
      </p>

      {params.error && (
        <p className="mt-4 rounded-md bg-red-50 px-4 py-2 text-sm text-red-600">{params.error}</p>
      )}
      {params.success && (
        <p className="mt-4 rounded-md bg-green-50 px-4 py-2 text-sm text-green-700">
          {params.success}
        </p>
      )}

      <form action={createCategory} className="mt-8 rounded-lg border border-zinc-200 p-5 space-y-4">
        <h2 className="text-sm font-semibold">New category</h2>
        <div>
          <label htmlFor="name" className="block text-sm font-medium mb-1">
            Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            placeholder="e.g. Research, Ideas, Work"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="description" className="block text-sm font-medium mb-1">
            Description{" "}
            <span className="font-normal text-zinc-400">(optional — helps AI classify)</span>
          </label>
          <input
            id="description"
            name="description"
            type="text"
            placeholder="e.g. Saved research and references"
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Create
        </button>
      </form>

      <div className="mt-8">
        <h2 className="text-sm font-semibold text-zinc-500 uppercase tracking-wide">
          Your categories ({categories?.length ?? 0})
        </h2>

        {!categories || categories.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-500">No categories yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {categories.map((cat) => (
              <li
                key={cat.id}
                className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm text-zinc-900">{cat.name}</p>
                  {cat.description && (
                    <p className="text-xs text-zinc-500 mt-0.5 truncate">{cat.description}</p>
                  )}
                </div>
                <form action={deleteCategory}>
                  <input type="hidden" name="categoryId" value={cat.id} />
                  <button
                    type="submit"
                    className="text-xs text-zinc-400 hover:text-red-500 transition-colors"
                  >
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
