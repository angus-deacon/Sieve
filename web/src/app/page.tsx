import { redirect } from "next/navigation";
import { logout } from "@/app/auth/actions";
import CaptureForm from "@/components/capture-form";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Capture</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Drop a thought or upload a document. Sieve routes it automatically.
          </p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-md border border-zinc-200 px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-50"
          >
            Sign out
          </button>
        </form>
      </div>

      <div className="mt-8">
        <CaptureForm />
      </div>
    </main>
  );
}
